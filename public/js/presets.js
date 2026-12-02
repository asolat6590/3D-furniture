// Базовые наборы мебели для комнат и их расстановка. Без DOM.
import { findPlace, footprint, overlap, validate } from './geometry.js';
import { WALLS, wallLength } from './openings.js';

// Порядок важен: сначала крупное; стул идёт после своего стола.
export const PRESETS = {
  living: ['sofa', 'tv-stand', 'coffee-table', 'armchair', 'bookcase'],
  bedroom: ['bed-double', 'wardrobe', 'dresser', 'nightstand'],
  kitchen: ['fridge', 'stove', 'kitchen-sink', 'kitchen-cabinet', 'dining-table', 'chair', 'chair'],
  bathroom: ['bathtub', 'washbasin', 'toilet', 'washer'],
  toilet: ['toilet', 'washbasin', 'wall-cabinet'],
  children: ['bed-single', 'wardrobe', 'desk', 'chair', 'toy-box'],
  office: ['desk', 'chair', 'bookcase', 'armchair'],
  hallway: ['wardrobe', 'shoe-cabinet', 'coat-rack', 'bench'],
  balcony: ['coffee-table', 'chair', 'chair', 'wall-cabinet'],
};

// Положение, при котором спинка смотрит на стену.
const FACING = {
  top: { rotated: false, flipped: false },
  right: { rotated: true, flipped: false },
  bottom: { rotated: false, flipped: true },
  left: { rotated: true, flipped: true },
};
const OPPOSITE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

// Предпочтительная стена; остальные пробуются, если там нет места.
const PREFERRED = {
  sofa: 'bottom', 'tv-stand': 'top', wardrobe: 'left', bookcase: 'right', armchair: 'left',
  stove: 'top', 'kitchen-sink': 'top', 'kitchen-cabinet': 'top', fridge: 'top',
  'dining-table': 'bottom', toilet: 'right', washbasin: 'left', washer: 'bottom',
  dresser: 'right', 'shoe-cabinet': 'right', bench: 'right',
};

const wallOf = (item) => WALLS[(item.rotated ? 1 : 0) + (item.flipped ? 2 : 0)];

// Высокий предмет не должен закрывать окно.
function hidesWindow(item, wall, windows) {
  const r = footprint(item);
  const [from, size] = wall === 'top' || wall === 'bottom' ? [r.x, r.w] : [r.y, r.h];
  return windows.some((w) => w.wall === wall && item.height > w.sill
    && from < w.offset + w.width && w.offset < from + size);
}

const isFree = (item, room, items) => validate(item, room, items).every((issue) => issue.type === 'ceiling');

// Стул встаёт перед столом лицом к нему.
function seatSpot(chair, room, items) {
  for (const table of items.filter((i) => ['desk', 'dining-table', 'coffee-table'].includes(i.type.id))) {
    const t = footprint(table);
    for (const side of [OPPOSITE[wallOf(table)], wallOf(table), 'left', 'right']) {
      // side — с какой стороны стола сидят; спинка стула смотрит туда же.
      const candidate = { ...chair, ...FACING[side] };
      const c = footprint(candidate);
      const across = side === 'top' || side === 'bottom';
      const span = across ? t.w - c.w : t.h - c.h;
      for (const share of [0.5, 0, 1]) {
        const along = Math.round(Math.max(0, span) * share);
        candidate.x = across ? t.x + along : side === 'left' ? t.x - c.w : t.x + t.w;
        candidate.y = across ? (side === 'top' ? t.y - c.h : t.y + t.h) : t.y + along;
        if (isFree(candidate, room, items)) return candidate;
      }
    }
  }
  return null;
}

// Вплотную к стене: от начала стены с шагом 5 см, включая дальний угол.
function wallSpot(item, room, items, windows) {
  const first = PREFERRED[item.type.id] ?? 'top';
  const order = [...new Set([first, ...WALLS])];
  for (const keepWindows of [true, false]) {
    for (const wall of order) {
      const candidate = { ...item, ...FACING[wall] };
      const { w, h } = footprint(candidate);
      const across = wall === 'top' || wall === 'bottom';
      const max = wallLength(wall, room) - (across ? w : h);
      if (max < 0) continue;
      for (let step = 0; step < max + 5; step += 5) {
        const along = Math.min(step, max);
        candidate.x = across ? along : wall === 'left' ? 0 : room.width - w;
        candidate.y = across ? (wall === 'top' ? 0 : room.length - h) : along;
        if (isFree(candidate, room, items) && !(keepWindows && hidesWindow(candidate, wall, windows))) {
          return candidate;
        }
      }
    }
  }
  return null;
}

// Каких предметов набора ещё нет в комнате (повторы учитываются по количеству).
export function missingFromPreset(roomType, items) {
  const have = new Map();
  for (const item of items) have.set(item.type.id, (have.get(item.type.id) ?? 0) + 1);
  return (PRESETS[roomType] ?? []).filter((id) => {
    const left = have.get(id) ?? 0;
    have.set(id, left - 1);
    return left <= 0;
  });
}

// Расставляет новые предметы, не двигая имеющиеся и не создавая пересечений.
export function furnish(room, windows, items, newItems) {
  const placed = [...items];
  const added = [];
  const skipped = [];
  for (const item of newItems) {
    let spot = item.type.id === 'chair' ? seatSpot(item, room, placed) : null;
    spot ??= wallSpot(item, room, placed, windows);
    if (!spot) {
      const free = findPlace(item, room, placed);
      spot = free && { ...item, ...free };
    }
    if (!spot || item.height > room.height) {
      skipped.push(item);
      continue;
    }
    // Проверка на случай ошибки в расстановке: пересечений быть не должно.
    if (placed.some((other) => overlap(footprint(spot), footprint(other)))) {
      skipped.push(item);
      continue;
    }
    placed.push(spot);
    added.push(spot);
  }
  return { added, skipped };
}
