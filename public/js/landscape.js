// Простой ландшафт вокруг дома: луг с холмами, дорога, деревья, домики, небо.
import { GLOW, OUTSIDE, scaled } from './mesh.js';

const GROUND = -12; // земля чуть ниже пола комнаты
const SIZE = 6000; // половина стороны участка
const CELL = 400;

// Высота земли относительно центра комнаты: рядом ровно, дальше холмы.
function heightAt(dx, dz) {
  const rise = Math.min(1, Math.max(0, (Math.hypot(dx, dz) - 2000) / 2500));
  const wave = 1 + Math.sin(dx / 700) * Math.cos(dz / 900);
  return GROUND + rise * (150 + wave * 260);
}

// Повторяемый «случайный» генератор: пейзаж одинаков при каждом входе.
function random(seed) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
}

export function addLandscape(builder, room, night) {
  const { triangle, quad, box } = builder;
  const cx = room.width / 2;
  const cz = room.length / 2;
  const at = (dx, dz, up = 0) => [cx + dx, heightAt(dx, dz) + up, cz + dz];
  const next = random(7);

  for (let dx = -SIZE; dx < SIZE; dx += CELL) {
    for (let dz = -SIZE; dz < SIZE; dz += CELL) {
      const green = scaled([0.36, 0.60, 0.27], 0.9 + next() * 0.2);
      triangle(at(dx, dz), at(dx + CELL, dz), at(dx + CELL, dz + CELL), green, OUTSIDE);
      triangle(at(dx, dz), at(dx + CELL, dz + CELL), at(dx, dz + CELL), green, OUTSIDE);
    }
  }

  // Дорога перед верхней стеной.
  const road = -cz - 700;
  quad(at(-1800, road, 2), at(1800, road, 2), at(1800, road - 220, 2), at(-1800, road - 220, 2), [0.36, 0.36, 0.38], OUTSIDE);
  for (let dx = -1700; dx < 1700; dx += 300) {
    quad(at(dx, road - 105, 4), at(dx + 150, road - 105, 4), at(dx + 150, road - 117, 4), at(dx, road - 117, 4), [0.9, 0.9, 0.85], OUTSIDE);
  }

  function tree(dx, dz, size) {
    const [x, y, z] = at(dx, dz);
    box({ x: x - 12 * size, y, z: z - 12 * size, w: 24 * size, h: 90 * size, d: 24 * size }, [0.45, 0.31, 0.20], OUTSIDE);
    const crown = scaled([0.20, 0.46, 0.22], 0.85 + next() * 0.35);
    const r = 90 * size;
    const top = [x, y + 330 * size, z];
    const base = [[x - r, y + 70 * size, z - r], [x + r, y + 70 * size, z - r], [x + r, y + 70 * size, z + r], [x - r, y + 70 * size, z + r]];
    base.forEach((corner, i) => triangle(corner, base[(i + 1) % 4], top, crown, OUTSIDE));
  }

  // Деревья вокруг дома, но не вплотную к стенам и не на дороге.
  const clear = Math.hypot(cx, cz) + 300;
  for (let placed = 0; placed < 90;) {
    const angle = next() * Math.PI * 2;
    const distance = clear + next() * 3200;
    const dx = Math.cos(angle) * distance;
    const dz = Math.sin(angle) * distance;
    if (dz < road + 150 && dz > road - 370) continue;
    tree(dx, dz, 0.7 + next() * 0.7);
    placed++;
  }

  function house(dx, dz, color) {
    const [x, y, z] = at(dx, dz);
    box({ x: x - 200, y, z: z - 150, w: 400, h: 260, d: 300 }, color, OUTSIDE, true);
    const roof = [0.62, 0.26, 0.20];
    const left = [x - 220, y + 260];
    const right = [x + 220, y + 260];
    const ridge = y + 430;
    quad([...left, z - 170], [...left, z + 170], [x, ridge, z + 170], [x, ridge, z - 170], roof, OUTSIDE);
    quad([...right, z - 170], [...right, z + 170], [x, ridge, z + 170], [x, ridge, z - 170], roof, OUTSIDE);
    for (const side of [-170, 170]) triangle([...left, z + side], [...right, z + side], [x, ridge, z + side], color, OUTSIDE);
    // Окна соседей: ночью горят.
    for (const front of [-152, 152]) {
      for (const wx of [-110, 40]) {
        quad(
          [x + wx, y + 90, z + front], [x + wx + 70, y + 90, z + front],
          [x + wx + 70, y + 180, z + front], [x + wx, y + 180, z + front],
          night ? [1, 0.82, 0.40] : [0.35, 0.48, 0.62],
          night ? GLOW : OUTSIDE,
        );
      }
    }
  }
  house(-750, road - 700, [0.90, 0.80, 0.62]);
  house(850, road - 900, [0.80, 0.84, 0.88]);
  house(1900, cz + 500, [0.88, 0.70, 0.60]);

  // Солнце или луна: за верхней стеной, чтобы было видно из окна.
  const sky = at(900, -7000);
  sky[1] = 1900;
  const radius = night ? 170 : 260;
  const disc = night ? [0.92, 0.94, 1] : [1, 0.93, 0.55];
  for (let i = 0; i < 24; i++) {
    const point = (k) => {
      const a = (k / 24) * Math.PI * 2;
      return [sky[0] + Math.cos(a) * radius, sky[1] + Math.sin(a) * radius, sky[2]];
    };
    triangle(sky, point(i), point(i + 1), disc, GLOW);
  }

  if (!night) return;
  for (let i = 0; i < 350; i++) {
    const angle = next() * Math.PI * 2;
    const up = 0.08 + next() * 1.2;
    const x = cx + Math.cos(angle) * Math.cos(up) * 9000;
    const y = Math.sin(up) * 9000;
    const z = cz + Math.sin(angle) * Math.cos(up) * 9000;
    triangle([x - 14, y, z], [x + 14, y, z], [x, y + 24, z], [0.95, 0.96, 1], GLOW);
  }
}
