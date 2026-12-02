// Полноэкранный 3D-вид комнаты на чистом WebGL: обзор мышью, ходьба.
import { aimedItem, entryPitch, entryPoint, eyeHeight, itemBoxes, walk } from './scene.js';

const SPEED = 150; // см/с, с Shift вдвое быстрее
const TURN = 1.8; // рад/с

const COLORS = {
  'bed-double': [0.45, 0.58, 0.76], 'bed-single': [0.45, 0.58, 0.76],
  sofa: [0.40, 0.58, 0.50], armchair: [0.74, 0.52, 0.40],
  wardrobe: [0.66, 0.48, 0.31], dresser: [0.72, 0.56, 0.38], nightstand: [0.72, 0.56, 0.38],
  desk: [0.60, 0.45, 0.32], 'dining-table': [0.55, 0.38, 0.26],
  chair: [0.76, 0.62, 0.34], bookcase: [0.58, 0.46, 0.36],
};
const BAD = [0.86, 0.24, 0.20];

const VERTEX = `
attribute vec3 position;
attribute vec3 color;
uniform mat4 matrix;
varying vec3 shade;
void main() { shade = color; gl_Position = matrix * vec4(position, 1.0); }`;
const FRAGMENT = `
precision mediump float;
varying vec3 shade;
void main() { gl_FragColor = vec4(shade, 1.0); }`;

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

// Вершины сцены: треугольники и линии, по 6 чисел (позиция и цвет).
function buildMesh(room, items, badIds) {
  const triangles = [];
  const lines = [];
  const quad = (a, b, c, d, color) => {
    for (const point of [a, b, c, a, c, d]) triangles.push(...point, ...color);
  };
  const line = (a, b, color) => lines.push(...a, ...color, ...b, ...color);
  const scaled = (color, k) => color.map((channel) => Math.min(1, channel * k));

  const { width: W, length: L, height: H } = room;
  quad([0, 0, 0], [W, 0, 0], [W, 0, L], [0, 0, L], [0.70, 0.60, 0.47]); // пол
  quad([0, H, 0], [W, H, 0], [W, H, L], [0, H, L], [0.96, 0.96, 0.95]); // потолок
  quad([0, 0, 0], [W, 0, 0], [W, H, 0], [0, H, 0], [0.90, 0.88, 0.83]);
  quad([0, 0, L], [W, 0, L], [W, H, L], [0, H, L], [0.86, 0.84, 0.79]);
  quad([0, 0, 0], [0, 0, L], [0, H, L], [0, H, 0], [0.81, 0.79, 0.75]);
  quad([W, 0, 0], [W, 0, L], [W, H, L], [W, H, 0], [0.77, 0.75, 0.71]);

  const seam = [0.58, 0.49, 0.38];
  for (let x = 50; x < W; x += 50) line([x, 0.3, 0], [x, 0.3, L], seam);
  for (let z = 50; z < L; z += 50) line([0, 0.3, z], [W, 0.3, z], seam);

  const edge = [0.42, 0.40, 0.37];
  for (const y of [0.5, H - 0.5]) {
    line([0, y, 0], [W, y, 0], edge);
    line([W, y, 0], [W, y, L], edge);
    line([W, y, L], [0, y, L], edge);
    line([0, y, L], [0, y, 0], edge);
  }
  for (const [x, z] of [[0, 0], [W, 0], [W, L], [0, L]]) line([x, 0, z], [x, H, z], edge);

  for (const item of items) {
    const base = badIds.has(item.id) ? BAD : COLORS[item.type.id] ?? [0.6, 0.6, 0.6];
    for (const box of itemBoxes(item)) {
      const color = scaled(base, box.tone);
      const [x1, y1, z1] = [box.x, box.y, box.z];
      const [x2, y2, z2] = [x1 + box.w, y1 + box.h, z1 + box.d];
      const p = [
        [x1, y1, z1], [x2, y1, z1], [x2, y1, z2], [x1, y1, z2],
        [x1, y2, z1], [x2, y2, z1], [x2, y2, z2], [x1, y2, z2],
      ];
      // Разная яркость граней вместо расчёта освещения.
      const faces = [
        [[4, 5, 6, 7], 1.08], [[0, 1, 2, 3], 0.5], [[0, 1, 5, 4], 0.86],
        [[3, 2, 6, 7], 0.96], [[0, 3, 7, 4], 0.74], [[1, 2, 6, 5], 0.8],
      ];
      for (const [corners, light] of faces) quad(...corners.map((i) => p[i]), scaled(color, light));
      const dark = scaled(color, 0.45);
      for (let i = 0; i < 4; i++) {
        line(p[i], p[(i + 1) % 4], dark);
        line(p[i + 4], p[((i + 1) % 4) + 4], dark);
        line(p[i], p[i + 4], dark);
      }
    }
  }
  return { triangles: new Float32Array(triangles), lines: new Float32Array(lines) };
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

  const matrix = gl.getUniformLocation(program, 'matrix');
  const position = gl.getAttribLocation(program, 'position');
  const color = gl.getAttribLocation(program, 'color');
  gl.enableVertexAttribArray(position);
  gl.enableVertexAttribArray(color);

  const upload = (data) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buffer, count: data.length / 6 };
  };
  const draw = (part, mode) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, part.buffer);
    gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(color, 3, gl.FLOAT, false, 24, 12);
    gl.drawArrays(mode, 0, part.count);
  };
  let parts = [];

  return {
    load(mesh) {
      for (const part of parts) gl.deleteBuffer(part.buffer);
      parts = [upload(mesh.triangles), upload(mesh.lines)];
    },
    render(camera) {
      const ratio = window.devicePixelRatio || 1;
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      if (!width || !height) return;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.clearColor(0.12, 0.13, 0.14, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(matrix, false, cameraMatrix(camera, width / height));
      draw(parts[0], gl.TRIANGLES);
      draw(parts[1], gl.LINES);
    },
  };
}

export function createView3d(root, { getScene, onRotate, onClose }) {
  const canvas = root.querySelector('canvas');
  const closeButton = root.querySelector('[data-close]');
  const status = root.querySelector('[data-status]');
  const pressed = new Map(); // источник (клавиша или кнопка) → движение
  let renderer;
  let scene = null;
  let camera = null;
  let look = null;
  let frame = 0;
  let last = 0;
  let wentFullscreen = false;

  function tick(time) {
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
    camera.yaw += Math.sign(turn) * TURN * dt;
    if (forward || side) {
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
    renderer.render(camera);
    frame = requestAnimationFrame(tick);
  }

  function reload() {
    scene = getScene();
    renderer.load(buildMesh(scene.room, scene.items, scene.badIds));
  }

  // Поворачивает предмет, на который смотрит камера.
  function rotateAimed() {
    if (!camera || !renderer) return;
    const item = aimedItem(camera, scene.items);
    status.textContent = onRotate(item);
    if (item) reload();
  }

  function open(personHeight) {
    root.hidden = false;
    renderer ??= createRenderer(canvas);
    root.querySelector('[data-unsupported]').hidden = Boolean(renderer);
    // Настоящий полный экран, если браузер разрешает; иначе вид занимает всё окно.
    root.requestFullscreen?.().then(() => { wentFullscreen = true; }).catch(() => {});
    closeButton.focus();
    if (!renderer) return;

    status.textContent = '';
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
    pressed.clear();
    last = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }

  function close() {
    if (root.hidden) return;
    cancelAnimationFrame(frame);
    pressed.clear();
    look = null;
    wentFullscreen = false;
    if (document.fullscreenElement === root) document.exitFullscreen();
    root.hidden = true;
    onClose();
  }

  document.addEventListener('keydown', (event) => {
    if (root.hidden) return;
    if (event.code === 'Escape') close();
    else if (event.code === 'KeyR' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) rotateAimed();
    else if (event.code in MOVES && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      pressed.set(event.code, { move: MOVES[event.code], fast: event.shiftKey });
    }
  });
  document.addEventListener('keyup', (event) => pressed.delete(event.code));
  window.addEventListener('blur', () => pressed.clear());
  // В полном экране Esc забирает браузер: закрываем вид по выходу из него.
  document.addEventListener('fullscreenchange', () => {
    if (wentFullscreen && !document.fullscreenElement) close();
  });
  closeButton.addEventListener('click', close);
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
    look = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!look || !camera) return;
    camera.yaw += (event.clientX - look.x) * 0.004;
    camera.pitch = Math.max(-1.4, Math.min(1.4, camera.pitch - (event.clientY - look.y) * 0.004));
    look = { x: event.clientX, y: event.clientY };
  });
  const endLook = () => { look = null; };
  canvas.addEventListener('pointerup', endLook);
  canvas.addEventListener('pointercancel', endLook);
  canvas.addEventListener('lostpointercapture', endLook);

  return { open, close, isOpen: () => !root.hidden };
}
