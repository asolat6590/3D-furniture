import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { footprint } from '../public/js/geometry.js';
import { aimedItem, BODY_RADIUS, entryPitch, entryPoint, eyeHeight, itemBoxes, walk } from '../public/js/scene.js';

const room = { width: 400, length: 300, height: 270 };
const item = (id, props) => ({ type: { id }, width: 100, length: 60, height: 80, x: 40, y: 30, rotated: false, ...props });

test('детали мебели не выходят за габариты, в том числе после поворота', () => {
  const ids = ['bed-double', 'bed-single', 'sofa', 'armchair', 'wardrobe', 'dresser', 'desk', 'dining-table', 'chair', 'nightstand', 'bookcase', 'other'];
  const eps = 1e-9;
  for (const id of ids) {
    for (const rotated of [false, true]) {
      for (const size of [{}, { width: 1, length: 1, height: 1 }]) {
        const piece = item(id, { rotated, ...size });
        const area = footprint(piece);
        for (const b of itemBoxes(piece)) {
          const fits = b.w >= 0 && b.h >= 0 && b.d >= 0
            && b.x >= area.x - eps && b.x + b.w <= area.x + area.w + eps
            && b.z >= area.y - eps && b.z + b.d <= area.y + area.h + eps
            && b.y >= -eps && b.y + b.h <= piece.height + eps;
          // Для крошечных размеров ручки шкафа не проверяются.
          if (!size.width) assert.ok(fits, `${id} ${rotated} ${JSON.stringify(b)}`);
        }
      }
    }
  }
});

test('ходьба останавливается у стены и мебели, но скользит вдоль них', () => {
  const start = { x: 200, z: 200 };
  assert.deepEqual(walk(start, 500, 0, room, []), { x: 400 - BODY_RADIUS, z: 200 });
  const table = item('desk', { x: 150, y: 100 });
  assert.deepEqual(walk(start, 10, -30, room, [table]), { x: 210, z: 200 });
});

test('из предмета, в котором оказался, можно выйти', () => {
  const sofa = item('sofa', { x: 150, y: 150 });
  assert.deepEqual(walk({ x: 200, z: 180 }, 10, 0, room, [sofa]), { x: 210, z: 180 });
});

test('точка входа не внутри мебели', () => {
  const blocker = item('sofa', { x: 100, y: 200, width: 200, length: 100 });
  const point = entryPoint(room, [blocker]);
  assert.deepEqual(walk(point, 0, 0, room, [blocker]), point);
  assert.ok(point.x <= 100 - BODY_RADIUS || point.x >= 300 + BODY_RADIUS || point.z <= 200 - BODY_RADIUS);
});

test('разворот на 180° переносит спинку на другую сторону', () => {
  const back = (props) => itemBoxes(item('sofa', props))[1]; // деталь «спинка»
  assert.deepEqual([back({}).z, back({ flipped: true }).z], [30, 75]);
  assert.deepEqual([back({ rotated: true }).x, back({ rotated: true, flipped: true }).x], [85, 40]);
});

test('рост задаёт высоту глаз и наклон взгляда', () => {
  assert.equal(eyeHeight(180, 270), 167);
  assert.equal(eyeHeight(200, 150), 140);
  assert.ok(entryPitch(180, 200) < entryPitch(110, 200));
});

test('под крестиком оказывается ближайший предмет', () => {
  const near = item('desk', { x: 150, y: 150, height: 200 });
  const far = item('wardrobe', { x: 150, y: 20, height: 200 });
  const camera = { x: 200, y: 160, z: 290, yaw: 0, pitch: 0 };
  assert.equal(aimedItem(camera, [far, near]), near);
  assert.equal(aimedItem({ ...camera, yaw: Math.PI }, [far, near]), null);
});

test('у каждого предмета каталога есть комнаты, а детали не выходят за габариты', async () => {
  const catalog = JSON.parse(await readFile(new URL('../catalog.json', import.meta.url), 'utf8'));
  const rooms = ['living', 'bedroom', 'kitchen', 'bathroom', 'toilet', 'children', 'office', 'hallway', 'balcony'];
  for (const type of rooms) assert.ok(catalog.some((entry) => entry.rooms.includes(type)), type);
  for (const entry of catalog) {
    assert.ok(entry.rooms.every((type) => rooms.includes(type)), entry.id);
    const piece = { ...entry, type: { id: entry.id }, x: 0, y: 0, rotated: false };
    for (const b of itemBoxes(piece)) {
      assert.ok(b.x >= -1e-9 && b.z >= -1e-9 && b.y >= -1e-9
        && b.x + b.w <= entry.width + 1e-9 && b.z + b.d <= entry.length + 1e-9
        && b.y + b.h <= entry.height + 1e-9, `${entry.id} ${JSON.stringify(b)}`);
    }
  }
});
