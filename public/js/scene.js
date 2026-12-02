// Чистая логика 3D-сцены без DOM: формы мебели и ходьба по комнате.
// Оси: x — ширина комнаты, z — длина (ось y плана), y — вверх. Всё в см.
import { footprint } from './geometry.js';

export const BODY_RADIUS = 20; // «толщина» человека при ходьбе

// Детали предмета в его собственных осях: [u, v, y, ширина, длина, высота, тон].
// u — вдоль ширины, v — вдоль длины (v = 0 — спинка), y — от пола.
// Все детали вместе не выходят за габариты предмета.
function parts(type, w, l, h) {
  const legs = (top, size) => [[0, 0], [w - size, 0], [0, l - size], [w - size, l - size]]
    .map(([u, v]) => [u, v, 0, size, size, top, 0.7]);

  switch (type) {
    case 'coffee-table':
    case 'bench':
    case 'desk':
    case 'dining-table': {
      const board = Math.min(5, h);
      return [[0, 0, h - board, w, l, board, 1], ...legs(h - board, Math.min(6, w / 4, l / 4))];
    }
    case 'chair': {
      const seat = h * 0.5;
      const board = Math.min(5, h * 0.1);
      return [
        [0, 0, seat - board, w, l, board, 1],
        [0, 0, seat, w, l * 0.12, h - seat, 0.85],
        ...legs(seat - board, Math.min(5, w / 4, l / 4)),
      ];
    }
    case 'bed-double':
    case 'bed-single':
      return [
        [0, 0, 0, w, l, h * 0.3, 0.65],
        [w * 0.03, l * 0.05, h * 0.3, w * 0.94, l * 0.93, h * 0.25, 1.15],
        [0, 0, 0, w, l * 0.05, h, 0.8],
        [w * 0.1, l * 0.08, h * 0.55, w * 0.8, l * 0.16, h * 0.1, 1.35],
      ];
    case 'sofa':
    case 'armchair': {
      const arm = Math.min(18, w * 0.18);
      return [
        [arm, l * 0.25, 0, w - arm * 2, l * 0.75, h * 0.5, 1.1],
        [0, 0, 0, w, l * 0.25, h, 0.85],
        [0, l * 0.25, 0, arm, l * 0.75, h * 0.7, 0.95],
        [w - arm, l * 0.25, 0, arm, l * 0.75, h * 0.7, 0.95],
      ];
    }
    case 'bookcase': {
      const side = Math.min(3, w / 4);
      const shelves = Array.from({ length: 6 }, (_, i) =>
        [side, 0, (i * (h - side)) / 5, w - side * 2, l, side, 1.15]);
      return [
        [0, 0, 0, side, l, h, 0.85],
        [w - side, 0, 0, side, l, h, 0.85],
        [side, 0, 0, w - side * 2, Math.min(2, l), h, 0.65],
        ...shelves,
      ];
    }
    case 'toilet':
      return [
        [w * 0.05, 0, h * 0.45, w * 0.9, l * 0.28, h * 0.55, 1], // бачок
        [w * 0.25, l * 0.2, 0, w * 0.5, l * 0.45, h * 0.4, 0.9],
        [w * 0.08, l * 0.28, h * 0.4, w * 0.84, l * 0.72, h * 0.12, 1.1],
      ];
    case 'bathtub': {
      const rim = Math.min(8, w / 8, l / 8);
      return [
        [0, 0, 0, w, l, h * 0.35, 0.9],
        [0, 0, h * 0.35, w, rim, h * 0.65, 1],
        [0, l - rim, h * 0.35, w, rim, h * 0.65, 1],
        [0, rim, h * 0.35, rim, l - rim * 2, h * 0.65, 1],
        [w - rim, rim, h * 0.35, rim, l - rim * 2, h * 0.65, 1],
      ];
    }
    case 'shower': {
      const post = Math.min(4, w / 8, l / 8);
      return [
        [0, 0, 0, w, l, h * 0.08, 1],
        [0, 0, h * 0.08, w, post, h * 0.92, 1.1], // задняя стенка
        ...legs(h, post),
        [0, l - post, h - post, w, post, post, 0.8],
        [w / 2 - 6, post, h * 0.85, 12, Math.min(18, l / 3), 4, 0.5],
      ];
    }
    case 'washbasin':
      return [
        [w * 0.3, l * 0.1, 0, w * 0.4, l * 0.5, h * 0.8, 0.9],
        [0, 0, h * 0.8, w, l, h * 0.17, 1.1],
        [w / 2 - 2, 0, h * 0.97, 4, l * 0.25, h * 0.03, 0.5],
      ];
    case 'stove':
      return [
        [0, 0, 0, w, l - 2, h * 0.96, 1],
        ...[0.15, 0.6].flatMap((u) => [0.12, 0.58].map((v) => [w * u, l * v, h * 0.96, w * 0.25, l * 0.25, h * 0.04, 0.2])),
        [w * 0.1, l - 2, h * 0.2, w * 0.8, 2, h * 0.5, 0.3], // дверца духовки
      ];
    case 'kitchen-sink':
      return [
        [0, 0, 0, w, l, h * 0.92, 1],
        [w * 0.15, l * 0.2, h * 0.92, w * 0.55, l * 0.6, h * 0.02, 0.5],
        [w * 0.42, 0, h * 0.92, 4, l * 0.2, h * 0.08, 0.4],
      ];
    case 'washer':
      return [
        [0, 0, 0, w, l - 2, h, 1],
        [w * 0.2, l - 2, h * 0.2, w * 0.6, 2, h * 0.5, 0.35],
        [w * 0.05, l - 2, h * 0.82, w * 0.9, 2, h * 0.12, 0.75],
      ];
    case 'fridge':
      return [
        [0, 0, 0, w, l - 3, h, 1],
        [0, l - 3, h * 0.64, w, 1, 1, 0.4],
        [w * 0.08, l - 3, h * 0.4, 3, 3, h * 0.18, 0.4],
        [w * 0.08, l - 3, h * 0.7, 3, 3, h * 0.18, 0.4],
      ];
    case 'coat-rack':
      return [
        [0, 0, 0, w, l, 5, 0.8],
        [w / 2 - 3, l / 2 - 3, 0, 6, 6, h, 1],
        [0, l / 2 - 2, h * 0.88, w, 4, 4, 0.9],
      ];
    case 'kitchen-cabinet':
    case 'tv-stand':
    case 'shoe-cabinet':
    case 'wall-cabinet':
    case 'toy-box':
    case 'wardrobe':
    case 'dresser':
    case 'nightstand': {
      const front = Math.min(2, l / 4); // ручки занимают самый край габарита
      const handle = type === 'wardrobe'
        ? [-4, 4].map((dx) => [w / 2 + dx - 1, l - front, h * 0.4, 2, front, h * 0.15, 0.4])
        : [0.3, 0.65].map((k) => [w * 0.35, l - front, h * k, w * 0.3, front, 3, 0.4]);
      return [[0, 0, 0, w, l - front, h, 1], ...handle];
    }
    default:
      return [[0, 0, 0, w, l, h, 1]];
  }
}

// Параллелепипеды предмета в координатах комнаты с учётом поворота.
export function itemBoxes(item) {
  const area = footprint(item);
  const { x, y } = area;
  const boxes = parts(item.type?.id, item.width, item.length, item.height)
    .map(([u, v, up, w, l, h, tone]) => (item.rotated
      // Поворот на 90°: спинка уходит к правой стороне.
      ? { x: x + item.length - v - l, y: up, z: y + u, w: l, h, d: w, tone }
      : { x: x + u, y: up, z: y + v, w, h, d: l, tone }));
  if (!item.flipped) return boxes;
  // Разворот на 180° внутри того же прямоугольника на полу.
  return boxes.map((box) => ({
    ...box,
    x: 2 * area.x + area.w - box.x - box.w,
    z: 2 * area.y + area.h - box.z - box.d,
  }));
}

export const eyeHeight = (personHeight, roomHeight) =>
  Math.min(Math.round(personHeight * 0.93), roomHeight - 10);

// Наклон взгляда на точку в 80 см от пола: чем выше глаза, тем сильнее вниз.
export function entryPitch(eye, distance) {
  return Math.max(-0.8, Math.min(0.3, -Math.atan2(eye - 80, Math.max(distance, 100))));
}

// Ближайший предмет, на который смотрит камера (по его габаритам), или null.
export function aimedItem(camera, items) {
  const cos = Math.cos(camera.pitch);
  const ray = [Math.sin(camera.yaw) * cos, Math.sin(camera.pitch), -Math.cos(camera.yaw) * cos];
  const origin = [camera.x, camera.y, camera.z];
  let best = null;
  for (const item of items) {
    const r = footprint(item);
    const min = [r.x, 0, r.y];
    const max = [r.x + r.w, item.height, r.y + r.h];
    let near = 0;
    let far = Infinity;
    for (let axis = 0; axis < 3; axis++) {
      const a = (min[axis] - origin[axis]) / ray[axis];
      const b = (max[axis] - origin[axis]) / ray[axis];
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    }
    if (near <= far && (!best || near < best.near)) best = { item, near };
  }
  return best?.item ?? null;
}

function inside(point, rect, radius) {
  return point.x > rect.x - radius && point.x < rect.x + rect.w + radius
    && point.z > rect.y - radius && point.z < rect.y + rect.h + radius;
}

// Шаг по комнате. Оси проверяются по отдельности, чтобы скользить вдоль препятствий.
// Из предмета, внутри которого уже стоишь, можно выйти.
export function walk(position, dx, dz, room, items) {
  const clamp = (value, size) => Math.min(Math.max(value, BODY_RADIUS), size - BODY_RADIUS);
  const blocks = items.map(footprint);
  let current = position;
  for (const next of [{ x: dx, z: 0 }, { x: 0, z: dz }]) {
    const target = { x: clamp(current.x + next.x, room.width), z: clamp(current.z + next.z, room.length) };
    const blocked = blocks.some((b) => inside(target, b, BODY_RADIUS) && !inside(current, b, BODY_RADIUS));
    if (!blocked) current = target;
  }
  return current;
}

// Свободная точка входа, ближайшая к середине нижней стены плана.
export function entryPoint(room, items) {
  const wanted = { x: room.width / 2, z: room.length - BODY_RADIUS - 5 };
  const blocks = items.map(footprint);
  let best = null;
  for (let x = BODY_RADIUS; x <= room.width - BODY_RADIUS; x += 5) {
    for (let z = BODY_RADIUS; z <= room.length - BODY_RADIUS; z += 5) {
      if (blocks.some((b) => inside({ x, z }, b, BODY_RADIUS))) continue;
      const distance = (x - wanted.x) ** 2 + (z - wanted.z) ** 2;
      if (!best || distance < best.distance) best = { x, z, distance };
    }
  }
  return best ? { x: best.x, z: best.z } : { x: wanted.x, z: wanted.z };
}
