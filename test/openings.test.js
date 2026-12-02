import test from 'node:test';
import assert from 'node:assert/strict';
import { opening, wallPieces, windowIssues } from '../public/js/openings.js';
import { buildMesh, STRIDE } from '../public/js/mesh.js';

const room = { width: 400, length: 300, height: 270 };
const win = (props) => ({ wall: 'top', offset: 100, width: 140, height: 130, sill: 90, ...props });
const area = (list) => list.reduce((sum, p) => sum + (p.u2 - p.u1) * (p.y2 - p.y1), 0);

test('стена вокруг окна: площадь без проёма', () => {
  assert.equal(area(wallPieces(400, 270, [opening(win(), room)])), 400 * 270 - 140 * 130);
  assert.equal(area(wallPieces(400, 270, [])), 400 * 270);
});

test('проверки окна: длина стены, потолок, наложение', () => {
  assert.deepEqual(windowIssues(win(), room, []), []);
  assert.deepEqual(windowIssues(win({ wall: 'left', offset: 200 }), room, []), [{ type: 'windowWide', cm: 40 }]);
  assert.deepEqual(windowIssues(win({ sill: 150 }), room, []), [{ type: 'windowHigh', cm: 10 }]);
  assert.deepEqual(windowIssues(win(), room, [win({ offset: 200 })]), [{ type: 'windowCross' }]);
  assert.deepEqual(windowIssues(win(), room, [win({ offset: 240 })]), []);
  assert.equal(opening(win({ offset: 500 }), room), null);
});

test('сцена строится днём и ночью без пустых чисел', () => {
  const scene = {
    room,
    windows: [win()],
    badIds: new Set(),
    items: [{ id: 1, type: { id: 'sofa' }, width: 220, length: 95, height: 85, x: 0, y: 0, rotated: false }],
  };
  for (const night of [false, true]) {
    const { triangles, lines } = buildMesh(scene, { night, lamp: night });
    assert.equal(triangles.length % (STRIDE * 3), 0);
    assert.equal(lines.length % (STRIDE * 2), 0);
    assert.ok(triangles.every(Number.isFinite) && lines.every(Number.isFinite));
  }
});
