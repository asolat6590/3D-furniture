// Отрисовка плана на Canvas и перетаскивание мебели.
import { footprint } from './geometry.js';
import { opening, wallLength, wallPoint } from './openings.js';

const MARGIN = 40; // поле вокруг комнаты, px

export function createPlan(canvas, { getScene, onSelect, onMove, onWindowMove }) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, left: 0, top: 0 };
  let drag = null;
  let frame = 0;

  // Перерисовка не чаще одного раза за кадр.
  function redraw() {
    frame ||= requestAnimationFrame(draw);
  }

  function draw() {
    frame = 0;
    const { room, items, selectedId, badIds, label, unit } = getScene();
    const ratio = window.devicePixelRatio || 1;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;

    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const scale = Math.min((width - MARGIN * 2) / room.width, (height - MARGIN * 2) / room.length);
    view = {
      scale,
      left: (width - room.width * scale) / 2,
      top: (height - room.length * scale) / 2,
    };
    const roomW = room.width * scale;
    const roomH = room.length * scale;

    ctx.fillStyle = '#fbfaf7';
    ctx.fillRect(view.left, view.top, roomW, roomH);

    // Выбранный предмет рисуется последним, поверх остальных.
    const ordered = [...items].sort((a, b) => (a.id === selectedId) - (b.id === selectedId));
    for (const item of ordered) {
      drawItem(item, item.id === selectedId, badIds.has(item.id), label(item));
    }

    ctx.strokeStyle = '#333';
    ctx.lineWidth = 3;
    ctx.strokeRect(view.left, view.top, roomW, roomH);

    drawWindows();

    ctx.fillStyle = '#333';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${room.width} ${unit}`, view.left + roomW / 2, view.top - 16);
    ctx.save();
    ctx.translate(view.left - 16, view.top + roomH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${room.length} ${unit}`, 0, 0);
    ctx.restore();
  }

  function drawWindows() {
    const { room, windows, badWindowIds } = getScene();
    for (const win of windows) {
      const hole = opening(win, room);
      if (!hole) continue;
      const [a, b] = [hole.u1, hole.u2].map((u) => {
        const [x, , z] = wallPoint(win.wall, u, 0, room);
        return [view.left + x * view.scale, view.top + z * view.scale];
      });
      for (const [color, width] of [[badWindowIds.has(win.id) ? '#b3261e' : '#3b82c4', 8], ['#dff1ff', 2]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(...a);
        ctx.lineTo(...b);
        ctx.stroke();
      }
    }
  }

  // Окно под указателем: полоса в 7 px вдоль его стены.
  function windowAt(point) {
    const { room, windows } = getScene();
    const reach = 7 / view.scale;
    return windows.findLast((win) => {
      const horizontal = win.wall === 'top' || win.wall === 'bottom';
      const u = horizontal ? point.x : point.y;
      const [x, , z] = wallPoint(win.wall, 0, 0, room);
      const distance = Math.abs(horizontal ? point.y - z : point.x - x);
      return distance <= reach && u >= win.offset && u <= win.offset + win.width;
    });
  }

  // Переносит окно на ближайшую к указателю стену.
  function dragWindow(point) {
    const { room, windows } = getScene();
    const win = windows.find((candidate) => candidate.id === drag.windowId);
    if (!win) return;
    const distances = {
      top: Math.abs(point.y), bottom: Math.abs(point.y - room.length),
      left: Math.abs(point.x), right: Math.abs(point.x - room.width),
    };
    const wall = Object.keys(distances).reduce((a, b) => (distances[b] < distances[a] ? b : a));
    const u = wall === 'top' || wall === 'bottom' ? point.x : point.y;
    const offset = Math.round(Math.min(u - win.width / 2, wallLength(wall, room) - win.width));
    onWindowMove(win.id, wall, Math.max(0, offset));
  }

  function drawItem(item, selected, bad, name) {
    const r = footprint(item);
    const x = view.left + r.x * view.scale;
    const y = view.top + r.y * view.scale;
    const w = r.w * view.scale;
    const h = r.h * view.scale;

    ctx.fillStyle = bad ? 'rgba(220, 60, 50, 0.45)' : 'rgba(90, 140, 120, 0.4)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = bad ? '#b3261e' : '#2f5d50';
    ctx.lineWidth = selected ? 3 : 1;
    ctx.strokeRect(x, y, w, h);

    // Толстая черта — задняя сторона (спинка), чтобы поворот был виден на плане.
    const back = (item.rotated ? 1 : 0) + (item.flipped ? 2 : 0); // верх, право, низ, лево
    const band = Math.min(5, w / 4, h / 4);
    ctx.fillStyle = bad ? '#b3261e' : '#2f5d50';
    ctx.fillRect(...[
      [x, y, w, band], [x + w - band, y, band, h], [x, y + h - band, w, band], [x, y, band, h],
    ][back]);

    // Стрелка смотрит вперёд: от спинки к лицевой стороне.
    const [fx, fy] = [[0, 1], [-1, 0], [0, -1], [1, 0]][back];
    const size = Math.max(4, Math.min(11, w / 5, h / 5));
    const tipX = x + w / 2 + fx * (w / 2 - 3);
    const tipY = y + h / 2 + fy * (h / 2 - 3);
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - fx * size - fy * size, tipY - fy * size + fx * size);
    ctx.lineTo(tipX - fx * size + fy * size, tipY - fy * size - fx * size);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = '#111';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, x + w / 2, y + h / 2 - 8);
    ctx.fillText(`${r.w} × ${r.h}`, x + w / 2, y + h / 2 + 8);
    ctx.restore();
  }

  // Координаты указателя в сантиметрах комнаты.
  function toRoom(event) {
    const box = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - box.left - view.left) / view.scale,
      y: (event.clientY - box.top - view.top) / view.scale,
    };
  }

  function itemAt(point) {
    const { items, selectedId } = getScene();
    const contains = (item) => {
      const r = footprint(item);
      return point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h;
    };
    const selected = items.find((item) => item.id === selectedId);
    return selected && contains(selected) ? selected : items.findLast(contains);
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const point = toRoom(event);
    const win = windowAt(point);
    if (win) {
      drag = { windowId: win.id };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    const item = itemAt(point);
    onSelect(item ? item.id : null);
    if (!item) return;
    drag = { id: item.id, dx: point.x - item.x, dy: point.y - item.y };
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', (event) => {
    const point = toRoom(event);
    if (!drag) {
      canvas.style.cursor = windowAt(point) || itemAt(point) ? 'grab' : 'default';
      return;
    }
    canvas.style.cursor = 'grabbing';
    if (drag.windowId) {
      dragWindow(point);
      return;
    }
    const { room, items } = getScene();
    const item = items.find((candidate) => candidate.id === drag.id);
    if (!item) return;
    const { w, h } = footprint(item);
    // Центр предмета не уходит из комнаты, чтобы его всегда можно было схватить.
    const clamp = (value, size, limit) => Math.min(Math.max(value, Math.ceil(-size / 2)), Math.floor(limit - size / 2));
    onMove(
      drag.id,
      clamp(Math.round(point.x - drag.dx), w, room.width),
      clamp(Math.round(point.y - drag.dy), h, room.length),
    );
  });

  const stop = () => { drag = null; };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('lostpointercapture', stop);

  new ResizeObserver(redraw).observe(canvas.parentElement);

  return { redraw };
}
