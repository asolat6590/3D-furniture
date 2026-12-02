// 3D-вид комнаты на чистом WebGL: обзор мышью, ходьба.
import { buildMesh, lampPosition, STRIDE } from './mesh.js';
import { MAX_WINDOWS, opening, wallPoint } from './openings.js';
import { aimedItem, entryPitch, entryPoint, eyeHeight, walk } from './scene.js';

const SPEED = 150; // см/с, с Shift вдвое быстрее
const TURN = 1.8; // рад/с

const VERTEX = `
attribute vec3 position;
attribute vec3 color;
attribute vec3 normal;
attribute float kind;
uniform mat4 matrix;
varying vec3 shade;
varying vec3 face;
varying vec3 point;
varying float type;
void main() {
  shade = color;
  face = normal;
  point = position;
  type = kind;
  gl_Position = matrix * vec4(position, 1.0);
}`;

// Теней нет: свет зависит только от направления грани и расстояния до источника.
const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 shade;
varying vec3 face;
varying vec3 point;
varying float type;
uniform vec3 eye;
uniform float night;
uniform float lampOn;
uniform vec3 lamp;
uniform vec3 windowAt[${MAX_WINDOWS}];
uniform vec3 windowDir[${MAX_WINDOWS}];
uniform float windowPower[${MAX_WINDOWS}];
uniform float overview;
uniform vec2 roomSize;

void main() {
  if (overview > 0.5) {
    // Без улицы, потолка и лампы; стены между камерой и комнатой прозрачны.
    if (type > 0.5 && type < 1.5) discard;
    if (type > 6.5) discard;
    if (type > 2.5 && type < 3.5 && eye.z < 0.0) discard;
    if (type > 3.5 && type < 4.5 && eye.x > roomSize.x) discard;
    if (type > 4.5 && type < 5.5 && eye.z > roomSize.y) discard;
    if (type > 5.5 && type < 6.5 && eye.x < 0.0) discard;
  }
  if ((type > 1.5 && type < 2.5) || type > 7.5) { gl_FragColor = vec4(shade, 1.0); return; }

  bool flat_ = dot(face, face) < 0.5; // линия
  vec3 n = flat_ ? vec3(0.0) : normalize(face);
  if (dot(n, eye - point) < 0.0) n = -n; // освещаем видимую сторону

  if (type > 0.5 && type < 1.5) {
    float sun = flat_ ? 0.4 : max(dot(n, normalize(vec3(0.4, 0.8, 0.3))), 0.0);
    vec3 light = mix(vec3(0.50) + vec3(0.62, 0.58, 0.48) * sun,
                     vec3(0.07, 0.09, 0.17) + vec3(0.08, 0.10, 0.18) * sun, night);
    gl_FragColor = vec4(shade * light, 1.0);
    return;
  }

  // Общий свет, чуть разный для граней, чтобы форма читалась.
  float form = flat_ ? 1.0 : 0.9 + 0.1 * n.y + 0.07 * n.x + 0.04 * n.z;
  vec3 light = mix(vec3(0.55), vec3(0.08, 0.09, 0.14), night) * form;

  vec3 daylight = mix(vec3(1.0, 0.97, 0.90), vec3(0.16, 0.22, 0.42), night);
  for (int i = 0; i < ${MAX_WINDOWS}; i++) {
    vec3 to = windowAt[i] - point;
    float d = length(to) + 0.001;
    vec3 l = to / d;
    float into = 0.3 + 0.7 * max(dot(-l, windowDir[i]), 0.0);
    float facing = flat_ ? 0.5 : 0.25 + 0.75 * max(dot(n, l), 0.0);
    light += daylight * windowPower[i] * into * facing / (1.0 + d * d / 60000.0);
  }

  vec3 toLamp = lamp - point;
  float far = length(toLamp) + 0.001;
  float facing = flat_ ? 0.5 : 0.25 + 0.75 * max(dot(n, toLamp / far), 0.0);
  light += lampOn * vec3(1.0, 0.82, 0.55) * 0.95 * facing / (1.0 + far * far / 60000.0);

  gl_FragColor = vec4(shade * min(light, vec3(1.15)), 1.0);
}`;

// Свет из окон для шейдера: центры проёмов, направление внутрь и сила по площади.
function windowLights(room, windows) {
  const inward = { top: [0, 0, 1], bottom: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0] };
  const at = new Float32Array(MAX_WINDOWS * 3);
  const dir = new Float32Array(MAX_WINDOWS * 3);
  const power = new Float32Array(MAX_WINDOWS);
  windows.slice(0, MAX_WINDOWS).forEach((win, i) => {
    const hole = opening(win, room);
    if (!hole) return;
    const center = wallPoint(win.wall, (hole.u1 + hole.u2) / 2, (hole.y1 + hole.y2) / 2, room);
    // Источник чуть внутри комнаты, чтобы свет ложился и на соседнюю часть стены.
    at.set(center.map((value, axis) => value + inward[win.wall][axis] * 20), i * 3);
    dir.set(inward[win.wall], i * 3);
    power[i] = Math.min(1.1, ((hole.u2 - hole.u1) * (hole.y2 - hole.y1)) / 14000);
  });
  return { at, dir, power };
}

// Клавиши и кнопки: [вперёд, вбок, поворот]. event.code не зависит от раскладки.
const MOVES = {
  KeyW: [1, 0, 0], ArrowUp: [1, 0, 0],
  KeyS: [-1, 0, 0], ArrowDown: [-1, 0, 0],
  KeyA: [0, -1, 0], KeyD: [0, 1, 0],
  ArrowLeft: [0, 0, -1], ArrowRight: [0, 0, 1],
};

// Матрицы 4×4 по столбцам, как их ждёт WebGL.
function multiply(a, b) {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k < 4; k++) out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
    }
  }
  return out;
}

function cameraMatrix({ x, y, z, yaw, pitch }, aspect) {
  const near = 2;
  const far = 20000;
  // Угол обзора 70° по вертикали, на узких экранах не уже 70° и по горизонтали.
  const f = Math.min(1, aspect) / Math.tan((35 * Math.PI) / 180);
  const projection = [
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ];
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const tilt = [1, 0, 0, 0, 0, cp, -sp, 0, 0, sp, cp, 0, 0, 0, 0, 1];
  const turn = [cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1];
  const shift = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1];
  return multiply(projection, multiply(tilt, multiply(turn, shift)));
}

function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  // Грани чуть отодвигаются, чтобы рёбра на них не мерцали.
  gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(1, 1);

  const uniform = (name) => gl.getUniformLocation(program, name);
  const attributes = [['position', 3], ['color', 3], ['normal', 3], ['kind', 1]].map(([name, size]) => {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    return { location, size };
  });

  const upload = (data) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buffer, count: data.length / STRIDE };
  };
  const draw = (part, mode) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, part.buffer);
    let offset = 0;
    for (const { location, size } of attributes) {
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
      offset += size;
    }
    gl.drawArrays(mode, 0, part.count);
  };
  let parts = [];
  let sky = [0, 0, 0];
  let nightSky = false;

  return {
    load(scene, mode) {
      for (const part of parts) gl.deleteBuffer(part.buffer);
      const mesh = buildMesh(scene, mode);
      parts = [upload(mesh.triangles), upload(mesh.lines)];
      nightSky = mode.night;
      sky = mode.night ? [0.03, 0.05, 0.12] : [0.62, 0.80, 0.96];
      const lights = windowLights(scene.room, scene.windows);
      gl.uniform3fv(uniform('windowAt[0]'), lights.at);
      gl.uniform3fv(uniform('windowDir[0]'), lights.dir);
      gl.uniform1fv(uniform('windowPower[0]'), lights.power);
      gl.uniform3fv(uniform('lamp'), lampPosition(scene.room));
      gl.uniform1f(uniform('night'), mode.night ? 1 : 0);
      gl.uniform1f(uniform('lampOn'), mode.lamp ? 1 : 0);
      gl.uniform2f(uniform('roomSize'), scene.room.width, scene.room.length);
    },
    render(camera, overview) {
      const ratio = window.devicePixelRatio || 1;
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      if (!width || !height) return;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.clearColor(...(overview ? sky.map((c) => c * 0.55 + (nightSky ? 0.02 : 0.38)) : sky), 1);
      gl.uniform1f(uniform('overview'), overview ? 1 : 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(uniform('matrix'), false, cameraMatrix(camera, width / height));
      gl.uniform3f(uniform('eye'), camera.x, camera.y, camera.z);
      draw(parts[0], gl.TRIANGLES);
      draw(parts[1], gl.LINES);
    },
  };
}

export function createView3d(root, { getScene, getText, onRotate }) {
  const canvas = root.querySelector('canvas');
  const fullButton = root.querySelector('[data-full]');
  const status = root.querySelector('[data-status]');
  const dayButton = root.querySelector('[data-daytime]');
  const lampButton = root.querySelector('[data-lamp]');
  const mode = { night: false, lamp: false };
  const pressed = new Map(); // источник (клавиша или кнопка) → движение
  let renderer;
  let scene = null;
  let camera = null;
  let look = null;
  let frame = 0;
  let last = 0;
  let personHeight = 175;
  let dirty = false; // сцена изменилась, перестроить перед кадром
  let orbit = null; // обзор снаружи: { yaw, pitch, distance }, иначе null
  const overviewButton = root.querySelector('[data-overview]');

  function tick(time) {
    if (dirty) {
      reload();
      // Комната могла стать меньше: камера остаётся внутри.
      if (!orbit) {
        Object.assign(camera, walk(camera, 0, 0, scene.room, scene.items));
        camera.y = eyeHeight(personHeight, scene.room.height);
      }
    }
    const dt = Math.min((time - last) / 1000, 0.05);
    last = time;
    let forward = 0;
    let side = 0;
    let turn = 0;
    for (const { move, fast } of pressed.values()) {
      const k = fast ? 2 : 1;
      forward += move[0] * k;
      side += move[1] * k;
      turn += move[2];
    }
    if (orbit) {
      // В обзоре вперёд и назад приближают, вбок и поворот вращают вокруг комнаты.
      orbit.yaw += Math.sign(turn - side) * TURN * dt;
      zoom(1 - Math.sign(forward) * dt);
      placeOrbit();
    } else if (forward || side) {
      const sin = Math.sin(camera.yaw);
      const cos = Math.cos(camera.yaw);
      const step = SPEED * dt;
      const limit = (value) => Math.max(-2, Math.min(2, value)) * step;
      const f = limit(forward);
      const s = limit(side);
      const next = walk(camera, sin * f + cos * s, -cos * f + sin * s, scene.room, scene.items);
      camera.x = next.x;
      camera.z = next.z;
    }
    if (!orbit) camera.yaw += Math.sign(turn) * TURN * dt;
    renderer.render(camera, Boolean(orbit));
    frame = requestAnimationFrame(tick);
  }

  const roomSpan = () => Math.hypot(scene.room.width, scene.room.length, scene.room.height);

  function zoom(factor) {
    orbit.distance = Math.max(roomSpan() * 0.5, Math.min(roomSpan() * 3, orbit.distance * factor));
  }

  // Камера на сфере вокруг середины комнаты, смотрит в её центр.
  function placeOrbit() {
    const { width, length, height } = scene.room;
    const flat = Math.cos(orbit.pitch) * orbit.distance;
    camera = {
      x: width / 2 - Math.sin(orbit.yaw) * flat,
      y: height * 0.3 - Math.sin(orbit.pitch) * orbit.distance,
      z: length / 2 + Math.cos(orbit.yaw) * flat,
      yaw: orbit.yaw,
      pitch: orbit.pitch,
    };
  }

  let inside = null; // где стояли до перехода в обзор

  function toggleOverview() {
    if (!camera || !renderer) return;
    if (orbit) {
      orbit = null;
      camera = inside;
      dirty = true; // комната могла измениться, пока смотрели снаружи
    } else {
      inside = camera;
      orbit = { yaw: 0.5, pitch: -0.75, distance: roomSpan() };
      placeOrbit();
    }
    root.classList.toggle('overview', Boolean(orbit));
    status.textContent = '';
    labelButtons();
  }

  function reload() {
    dirty = false;
    scene = getScene();
    renderer.load(scene, mode);
  }

  // Подписи кнопок показывают, что произойдёт по нажатию.
  function labelButtons() {
    dayButton.textContent = getText(mode.night ? 'toDay' : 'toNight');
    lampButton.textContent = getText(mode.lamp ? 'lampOff' : 'lampOn');
    overviewButton.textContent = getText(orbit ? 'toInside' : 'toOverview');
    root.querySelector('.overlay-hint').textContent = getText(orbit ? 'hintOverview' : 'hint3d');
    fullButton.textContent = getText(isFull() ? 'exitFull' : 'full');
  }

  // Ночью лампа включается сама, днём гаснет; кнопкой лампы это можно изменить.
  function toggleDay() {
    mode.night = !mode.night;
    mode.lamp = mode.night;
    labelButtons();
    if (renderer) reload();
  }

  function toggleLamp() {
    mode.lamp = !mode.lamp;
    labelButtons();
    if (renderer) reload();
  }

  // Поворачивает предмет, на который смотрит камера.
  function rotateAimed() {
    if (!camera || !renderer) return;
    const item = aimedItem(camera, scene.items);
    status.textContent = onRotate(item);
    if (item) reload();
  }

  const isFull = () => document.fullscreenElement === root || root.classList.contains('maximized');

  function toggleFull() {
    if (isFull()) {
      root.classList.remove('maximized');
      if (document.fullscreenElement === root) document.exitFullscreen();
    } else {
      // Вид сразу растягивается на всё окно, а полный экран — если браузер разрешит:
      // некоторые окна не отвечают на запрос ни согласием, ни отказом.
      root.classList.add('maximized');
      root.requestFullscreen?.().catch(() => {});
    }
    labelButtons();
    root.querySelector('canvas').focus();
  }

  // Ставит камеру у входа.
  function enter() {
    reload();
    const { room, items } = scene;
    const start = entryPoint(room, items);
    // Взгляд в сторону центра комнаты, наклон зависит от роста.
    const eye = eyeHeight(personHeight, room.height);
    camera = {
      ...start,
      y: eye,
      yaw: Math.atan2(room.width / 2 - start.x, start.z - room.length / 2),
      pitch: entryPitch(eye, Math.hypot(room.width / 2 - start.x, room.length / 2 - start.z)),
    };
  }

  function show() {
    if (!root.hidden) return;
    root.hidden = false;
    renderer ??= createRenderer(canvas);
    root.querySelector('[data-unsupported]').hidden = Boolean(renderer);
    status.textContent = '';
    labelButtons();
    if (!renderer) return;
    enter();
    pressed.clear();
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function hide() {
    if (root.hidden) return;
    cancelAnimationFrame(frame);
    pressed.clear();
    look = null;
    camera = null;
    orbit = null;
    root.classList.remove('overview');
    if (document.fullscreenElement === root) document.exitFullscreen();
    root.classList.remove('maximized');
    root.hidden = true;
  }

  const update = () => { dirty = Boolean(camera); };

  function setPersonHeight(value) {
    personHeight = value;
    update();
  }

  function relabel() {
    status.textContent = '';
    labelButtons();
  }

  // Клавиши действуют, пока вид открыт и фокус не в поле ввода.
  // R при открытом плане поворачивает предмет под крестиком только с фокусом в 3D.
  function handleKey(event) {
    if (root.hidden || event.ctrlKey || event.metaKey || event.altKey) return false;
    if (event.code === 'Escape' && root.classList.contains('maximized')) {
      toggleFull();
      return true;
    }
    if (event.target.closest('input, select, textarea')) return false;
    const focused = root.contains(event.target) || isFull();
    const planShown = root.parentElement.classList.contains('split');
    if (event.code === 'KeyR') {
      if (planShown && !focused) return false;
      if (!event.repeat) rotateAimed();
    } else if (event.code === 'KeyV') {
      if (!event.repeat) toggleOverview();
    } else if (event.code === 'KeyN') {
      if (!event.repeat) toggleDay();
    } else if (event.code === 'KeyL') {
      if (!event.repeat) toggleLamp();
    } else if (event.code in MOVES) {
      event.preventDefault();
      pressed.set(event.code, { move: MOVES[event.code], fast: event.shiftKey });
    } else return false;
    return true;
  }

  document.addEventListener('keyup', (event) => pressed.delete(event.code));
  window.addEventListener('blur', () => pressed.clear());
  // Выход из полного экрана по Esc сворачивает вид полностью.
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) root.classList.remove('maximized');
    labelButtons();
  });
  fullButton.addEventListener('click', toggleFull);
  overviewButton.addEventListener('click', toggleOverview);
  canvas.addEventListener('wheel', (event) => {
    if (!orbit) return;
    event.preventDefault();
    zoom(Math.exp(event.deltaY * 0.001));
  }, { passive: false });
  dayButton.addEventListener('click', toggleDay);
  lampButton.addEventListener('click', toggleLamp);
  root.querySelector('[data-rotate]').addEventListener('click', rotateAimed);

  for (const button of root.querySelectorAll('[data-move]')) {
    const release = () => pressed.delete(button);
    button.addEventListener('pointerdown', (event) => {
      button.setPointerCapture(event.pointerId);
      pressed.set(button, { move: MOVES[button.dataset.move] });
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  }

  canvas.addEventListener('pointerdown', (event) => {
    canvas.focus({ preventScroll: true });
    look = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!look || !camera) return;
    if (orbit) {
      orbit.yaw -= (event.clientX - look.x) * 0.006;
      orbit.pitch = Math.max(-1.5, Math.min(-0.15, orbit.pitch - (event.clientY - look.y) * 0.005));
      look = { x: event.clientX, y: event.clientY };
      return;
    }
    camera.yaw += (event.clientX - look.x) * 0.004;
    camera.pitch = Math.max(-1.4, Math.min(1.4, camera.pitch - (event.clientY - look.y) * 0.004));
    look = { x: event.clientX, y: event.clientY };
  });
  const endLook = () => { look = null; };
  canvas.addEventListener('pointerup', endLook);
  canvas.addEventListener('pointercancel', endLook);
  canvas.addEventListener('lostpointercapture', endLook);

  return { show, hide, update, setPersonHeight, relabel, handleKey };
}
