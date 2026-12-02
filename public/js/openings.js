// Окна: проверки и разрезание стены вокруг проёмов. Без DOM, всё в см.
// Окно: { wall: 'top'|'right'|'bottom'|'left', offset, width, height, sill }.
// offset считается по плану: для верхней и нижней стены слева, для боковых сверху.

export const WALLS = ['top', 'right', 'bottom', 'left'];
export const MAX_WINDOWS = 6; // столько источников света учитывает шейдер

export const wallLength = (wall, room) => (wall === 'top' || wall === 'bottom' ? room.width : room.length);

// Точка стены (u вдоль неё, y от пола) в координатах 3D-сцены.
export function wallPoint(wall, u, y, room) {
  if (wall === 'top') return [u, y, 0];
  if (wall === 'bottom') return [u, y, room.length];
  return [wall === 'left' ? 0 : room.width, y, u];
}

export function windowIssues(win, room, others) {
  const issues = [];
  const along = win.offset + win.width - wallLength(win.wall, room);
  if (along > 0) issues.push({ type: 'windowWide', cm: along });
  const up = win.sill + win.height - room.height;
  if (up > 0) issues.push({ type: 'windowHigh', cm: up });
  const crosses = others.some((o) => o.wall === win.wall
    && o.offset < win.offset + win.width && win.offset < o.offset + o.width
    && o.sill < win.sill + win.height && win.sill < o.sill + o.height);
  if (crosses) issues.push({ type: 'windowCross' });
  return issues;
}

// Часть окна, действительно лежащая на стене: { u1, u2, y1, y2 } или null.
export function opening(win, room) {
  const u1 = Math.max(0, win.offset);
  const u2 = Math.min(wallLength(win.wall, room), win.offset + win.width);
  const y1 = Math.max(0, win.sill);
  const y2 = Math.min(room.height, win.sill + win.height);
  return u2 > u1 && y2 > y1 ? { u1, u2, y1, y2 } : null;
}

// Прямоугольники сплошной части стены вокруг проёмов.
export function wallPieces(length, height, holes) {
  const cuts = (end, values) => [...new Set([0, end, ...values])].sort((a, b) => a - b);
  const us = cuts(length, holes.flatMap((h) => [h.u1, h.u2]));
  const ys = cuts(height, holes.flatMap((h) => [h.y1, h.y2]));
  const pieces = [];
  for (let i = 0; i < us.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const piece = { u1: us[i], u2: us[i + 1], y1: ys[j], y2: ys[j + 1] };
      const open = holes.some((h) => piece.u1 >= h.u1 && piece.u2 <= h.u2 && piece.y1 >= h.y1 && piece.y2 <= h.y2);
      if (!open) pieces.push(piece);
    }
  }
  return pieces;
}
