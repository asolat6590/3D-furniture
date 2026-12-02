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
  const { x, y } = footprint(item);
  return parts(item.type?.id, item.width, item.length, item.height)
    .map(([u, v, up, w, l, h, tone]) => (item.rotated
      // Поворот на 90°: спинка уходит к правой стороне.
      ? { x: x + item.length - v - l, y: up, z: y + u, w: l, h, d: w, tone }
      : { x: x + u, y: up, z: y + v, w, h, d: l, tone }));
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
