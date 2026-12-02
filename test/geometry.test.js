import test from 'node:test';
import assert from 'node:assert/strict';
import { findPlace, footprint, rotate, shortage, validate } from '../public/js/geometry.js';

const room = { width: 400, length: 300, height: 270 };
const item = (props) => ({ width: 100, length: 50, height: 80, x: 0, y: 0, rotated: false, ...props });

test('касание стен и соседа краями не нарушение', () => {
  assert.deepEqual(validate(item(), room, [item({ x: 100 }), item({ y: 50 })]), []);
});

test('выход за каждую стену с величиной', () => {
  const sides = (props) => validate(item(props), room, []).map((i) => [i.side, i.cm]);
  assert.deepEqual(sides({ x: -5 }), [['left', 5]]);
  assert.deepEqual(sides({ x: 310 }), [['right', 10]]);
  assert.deepEqual(sides({ y: -7 }), [['top', 7]]);
  assert.deepEqual(sides({ y: 262 }), [['bottom', 12]]);
});

test('пересечение и потолок', () => {
  const [hit, ceiling] = validate(item({ height: 280 }), room, [item({ x: 90, y: 40 })]);
  assert.deepEqual([hit.type, hit.x, hit.y], ['overlap', 10, 10]);
  assert.deepEqual([ceiling.type, ceiling.cm], ['ceiling', 10]);
});

test('поворот меняет стороны и сохраняет центр', () => {
  const turned = rotate(item({ x: 100, y: 100 }));
  assert.deepEqual(footprint(turned), { x: 125, y: 75, w: 50, h: 100 });
  let full = turned;
  const sides = [[turned.rotated, turned.flipped]];
  for (let i = 0; i < 3; i++) {
    full = rotate(full);
    sides.push([full.rotated, full.flipped]);
  }
  // Четыре разных положения, после четвёртого поворота — исходное.
  assert.deepEqual(sides, [[true, false], [false, true], [true, true], [false, false]]);
  assert.deepEqual(full, item({ x: 100, y: 100, flipped: false }));
});

test('findPlace находит щель точного размера', () => {
  const others = [
    item({ width: 150, length: 300 }),
    item({ width: 150, length: 300, x: 250 }),
  ];
  const place = findPlace(item({ width: 100, length: 300 }), room, others);
  assert.deepEqual(place, { x: 150, y: 0, rotated: false });
});

test('findPlace поворачивает, если иначе не помещается', () => {
  const others = [item({ width: 340, length: 300 })];
  const place = findPlace(item({ width: 200, length: 60 }), room, others);
  assert.deepEqual(place, { x: 340, y: 0, rotated: true });
});

test('findPlace не двигает предмет, который уже стоит свободно', () => {
  assert.deepEqual(findPlace(item({ x: 33, y: 44 }), room, []), { x: 33, y: 44, rotated: false });
});

test('shortage считает минимальное уменьшение каждой стороны', () => {
  const big = item({ width: 420, length: 320 });
  assert.equal(findPlace(big, room, []), null);
  // Ширину можно урезать до 300 и повернуть предмет; одной длины мало.
  assert.deepEqual(shortage(big, room, []), { width: 120, length: null });
  // Обе стороны слишком велики.
  assert.deepEqual(shortage(item({ width: 500, length: 500 }), room, []), { width: null, length: null });

  const long = item({ width: 410, length: 100 });
  assert.deepEqual(shortage(long, room, []), { width: 10, length: null });

  const others = [item({ width: 340, length: 300 })];
  // Свободна полоса 60×300.
  assert.deepEqual(shortage(item({ width: 72, length: 290 }), room, others), { width: 12, length: 230 });
});
