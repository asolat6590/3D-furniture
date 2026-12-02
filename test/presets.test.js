import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validate } from '../public/js/geometry.js';
import { furnish, missingFromPreset, PRESETS } from '../public/js/presets.js';

const catalog = JSON.parse(await readFile(new URL('../catalog.json', import.meta.url), 'utf8'));
const room = { width: 400, length: 300, height: 270 };
const windows = [{ wall: 'top', offset: 130, width: 140, height: 130, sill: 90 }];
let id = 0;
const make = (typeId) => {
  const type = catalog.find((entry) => entry.id === typeId);
  return { id: ++id, type, width: type.width, length: type.length, height: type.height, x: 0, y: 0, rotated: false };
};

test('каждый набор помещается в комнату 400×300 без нарушений', () => {
  for (const [roomType, ids] of Object.entries(PRESETS)) {
    for (const typeId of ids) {
      assert.ok(catalog.find((entry) => entry.id === typeId).rooms.includes(roomType), `${roomType}: ${typeId}`);
    }
    const { added, skipped } = furnish(room, windows, [], ids.map(make));
    assert.deepEqual(skipped.map((i) => i.type.id), [], roomType);
    for (const item of added) {
      assert.deepEqual(validate(item, room, added.filter((o) => o !== item)), [], `${roomType}: ${item.type.id}`);
    }
  }
});

test('в тесной комнате лишнее пропускается, стоящая мебель не меняется', () => {
  const small = { width: 200, length: 200, height: 270 };
  const own = make('wardrobe');
  const before = { ...own };
  const { added, skipped } = furnish(small, [], [own], PRESETS.bedroom.map(make));
  assert.ok(skipped.length > 0);
  assert.deepEqual(own, before);
  for (const item of added) {
    assert.deepEqual(validate(item, small, [own, ...added.filter((o) => o !== item)]), []);
  }
});

test('повторное нажатие добавляет только недостающее', () => {
  assert.deepEqual(missingFromPreset('kitchen', PRESETS.kitchen.map(make)), []);
  const rest = missingFromPreset('kitchen', [make('chair')]);
  assert.equal(rest.filter((typeId) => typeId === 'chair').length, 1);
});
