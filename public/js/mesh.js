// Построение вершин сцены: комната с окнами, мебель, лампа. Без DOM.
import { opening, WALLS, wallLength, wallPieces, wallPoint } from './openings.js';
import { itemBoxes } from './scene.js';
import { addLandscape } from './landscape.js';

// Как вершина освещается в шейдере.
export const INSIDE = 0; // комната: дневной свет из окон и лампа
export const OUTSIDE = 1; // улица: солнце или луна
export const GLOW = 2; // светится сама
// Освещаются как комната, но в обзоре могут скрываться.
export const WALL = 3; // 3…6: стены в порядке WALLS
export const CEILING = 7;
export const LAMP_GLOW = 8;

export const STRIDE = 10; // позиция 3, цвет 3, нормаль 3, тип 1

const COLORS = {
  'bed-double': [0.45, 0.58, 0.76], 'bed-single': [0.45, 0.58, 0.76],
  sofa: [0.40, 0.58, 0.50], armchair: [0.74, 0.52, 0.40],
  wardrobe: [0.66, 0.48, 0.31], dresser: [0.72, 0.56, 0.38], nightstand: [0.72, 0.56, 0.38],
  desk: [0.60, 0.45, 0.32], 'dining-table': [0.55, 0.38, 0.26],
  chair: [0.76, 0.62, 0.34], bookcase: [0.58, 0.46, 0.36],
  'tv-stand': [0.42, 0.34, 0.30], 'coffee-table': [0.64, 0.48, 0.32],
  'kitchen-cabinet': [0.80, 0.72, 0.58], 'kitchen-sink': [0.80, 0.72, 0.58],
  stove: [0.72, 0.73, 0.75], fridge: [0.82, 0.85, 0.88], washer: [0.85, 0.86, 0.88],
  bathtub: [0.88, 0.92, 0.95], washbasin: [0.88, 0.92, 0.95], toilet: [0.90, 0.92, 0.94],
  shower: [0.62, 0.76, 0.82], 'wall-cabinet': [0.68, 0.74, 0.72],
  'shoe-cabinet': [0.62, 0.50, 0.38], 'coat-rack': [0.40, 0.32, 0.26],
  bench: [0.68, 0.52, 0.34], 'toy-box': [0.86, 0.66, 0.30],
};
const BAD = [0.86, 0.24, 0.20];

// Отделка по виду комнаты: цвет пола и оттенок стен.
const FINISH = {
  living: [[0.70, 0.60, 0.47], [1, 1, 1]],
  bedroom: [[0.66, 0.54, 0.42], [0.98, 0.96, 1.03]],
  kitchen: [[0.74, 0.70, 0.62], [1.04, 1.01, 0.92]],
  bathroom: [[0.58, 0.68, 0.72], [0.91, 1.01, 1.07]],
  toilet: [[0.60, 0.64, 0.66], [0.94, 1.02, 1.03]],
  children: [[0.76, 0.62, 0.44], [1.04, 1.02, 0.88]],
  office: [[0.52, 0.42, 0.33], [0.94, 0.98, 0.96]],
  hallway: [[0.55, 0.50, 0.45], [1, 0.97, 0.94]],
  balcony: [[0.62, 0.45, 0.34], [0.96, 0.96, 0.98]],
};

export const scaled = (color, k) => color.map((channel) => Math.min(1, channel * k));

export function createBuilder() {
  const triangles = [];
  const lines = [];

  function triangle(a, b, c, color, kind = INSIDE) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...n) || 1;
    const normal = n.map((value) => value / length);
    for (const point of [a, b, c]) triangles.push(...point, ...color, ...normal, kind);
  }
  function quad(a, b, c, d, color, kind) {
    triangle(a, b, c, color, kind);
    triangle(a, c, d, color, kind);
  }
  // У линий нулевая нормаль: шейдер берёт только общий свет.
  function line(a, b, color, kind = INSIDE) {
    for (const point of [a, b]) lines.push(...point, ...color, 0, 0, 0, kind);
  }
  function box({ x, y, z, w, h, d }, color, kind = INSIDE, edges = false) {
    const [x2, y2, z2] = [x + w, y + h, z + d];
    const p = [
      [x, y, z], [x2, y, z], [x2, y, z2], [x, y, z2],
      [x, y2, z], [x2, y2, z], [x2, y2, z2], [x, y2, z2],
    ];
    for (const corners of [[4, 5, 6, 7], [0, 1, 2, 3], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]) {
      quad(...corners.map((i) => p[i]), color, kind);
    }
    if (!edges) return;
    const dark = scaled(color, 0.45);
    for (let i = 0; i < 4; i++) {
      line(p[i], p[(i + 1) % 4], dark, kind);
      line(p[i + 4], p[((i + 1) % 4) + 4], dark, kind);
      line(p[i], p[i + 4], dark, kind);
    }
  }

  return {
    triangle,
    quad,
    line,
    box,
    mesh: () => ({ triangles: new Float32Array(triangles), lines: new Float32Array(lines) }),
  };
}

export const lampPosition = (room) => [room.width / 2, room.height - 28, room.length / 2];

function addRoom(builder, room, windows, roomType) {
  const [floor, tint] = FINISH[roomType] ?? FINISH.living;
  const { quad, line, box } = builder;
  const { width: W, length: L, height: H } = room;
  quad([0, 0, 0], [W, 0, 0], [W, 0, L], [0, 0, L], floor); // пол
  quad([0, H, 0], [W, H, 0], [W, H, L], [0, H, L], [0.96, 0.96, 0.95], CEILING); // потолок

  const paint = { top: [0.90, 0.88, 0.83], bottom: [0.88, 0.86, 0.81], left: [0.85, 0.83, 0.79], right: [0.83, 0.81, 0.77] };
  const frame = [0.97, 0.97, 0.97];
  const dark = [0.45, 0.43, 0.40];

  for (const wall of WALLS) {
    const holes = windows.filter((w) => w.wall === wall).map((w) => opening(w, room)).filter(Boolean);
    const at = (u, y) => wallPoint(wall, u, y, room);
    const kind = WALL + WALLS.indexOf(wall);
    const rect = (u1, u2, y1, y2, color) => quad(at(u1, y1), at(u2, y1), at(u2, y2), at(u1, y2), color, kind);
    for (const p of wallPieces(wallLength(wall, room), H, holes)) rect(p.u1, p.u2, p.y1, p.y2, paint[wall].map((c, i) => Math.min(1, c * tint[i])));

    // Рама: бруски по краям проёма и переплёт крестом.
    for (const { u1, u2, y1, y2 } of holes) {
      const bar = (a, b, c, d) => {
        const [x1, , z1] = at(a, c);
        const [x2, , z2] = at(b, d);
        box({
          x: Math.min(x1, x2) - (x1 === x2 ? 2 : 0), y: c, z: Math.min(z1, z2) - (z1 === z2 ? 2 : 0),
          w: Math.abs(x2 - x1) || 4, h: d - c, d: Math.abs(z2 - z1) || 4,
        }, frame, kind, true);
      };
      const t = Math.min(5, (u2 - u1) / 6, (y2 - y1) / 6);
      bar(u1, u2, y1, y1 + t);
      bar(u1, u2, y2 - t, y2);
      bar(u1, u1 + t, y1 + t, y2 - t);
      bar(u2 - t, u2, y1 + t, y2 - t);
      const middle = (u1 + u2) / 2;
      bar(middle - t / 3, middle + t / 3, y1 + t, y2 - t);
      bar(u1 + t, u2 - t, y1 + (y2 - y1) * 0.66, y1 + (y2 - y1) * 0.66 + t / 1.5);
    }
  }

  const seam = [0.58, 0.49, 0.38];
  for (let x = 50; x < W; x += 50) line([x, 0.3, 0], [x, 0.3, L], seam);
  for (let z = 50; z < L; z += 50) line([0, 0.3, z], [W, 0.3, z], seam);
  for (const [y, kind] of [[0.5, INSIDE], [H - 0.5, CEILING]]) {
    line([0, y, 0], [W, y, 0], dark, kind);
    line([W, y, 0], [W, y, L], dark, kind);
    line([W, y, L], [0, y, L], dark, kind);
    line([0, y, L], [0, y, 0], dark, kind);
  }
  for (const [x, z] of [[0, 0], [W, 0], [W, L], [0, L]]) line([x, 0, z], [x, H, z], dark, CEILING);
}

function addLamp(builder, room, on) {
  const [x, y, z] = lampPosition(room);
  builder.box({ x: x - 1, y: y + 10, z: z - 1, w: 2, h: room.height - y - 10, d: 2 }, [0.2, 0.2, 0.2], CEILING);
  builder.box(
    { x: x - 18, y, z: z - 18, w: 36, h: 10, d: 36 },
    on ? [1, 0.93, 0.70] : [0.75, 0.73, 0.68],
    on ? LAMP_GLOW : CEILING,
    true,
  );
}

export function buildMesh({ room, items, badIds, windows, roomType }, { night, lamp }) {
  const builder = createBuilder();
  addRoom(builder, room, windows, roomType);
  addLamp(builder, room, lamp);
  for (const item of items) {
    const base = badIds.has(item.id) ? BAD : COLORS[item.type.id] ?? [0.6, 0.6, 0.6];
    for (const part of itemBoxes(item)) builder.box(part, scaled(base, part.tone), INSIDE, true);
  }
  addLandscape(builder, room, night);
  return builder.mesh();
}
