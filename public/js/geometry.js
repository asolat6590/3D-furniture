// Чистая геометрия плана. Все значения — целые сантиметры.
// Комната: { width (ось X), length (ось Y), height }.
// Предмет: { width, length, height, x, y, rotated }, x/y — левый верхний угол.

// Прямоугольник, который предмет занимает на полу с учётом поворота.
export function footprint(item) {
  return {
    x: item.x,
    y: item.y,
    w: item.rotated ? item.length : item.width,
    h: item.rotated ? item.width : item.length,
  };
}

// Глубина пересечения по осям или null. Касание краями пересечением не считается.
export function overlap(a, b) {
  const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return x > 0 && y > 0 ? { x, y } : null;
}

// Список нарушений для предмета. Пустой список — всё в порядке.
export function validate(item, room, others) {
  const r = footprint(item);
  const issues = [];
  const walls = {
    left: -r.x,
    right: r.x + r.w - room.width,
    top: -r.y,
    bottom: r.y + r.h - room.length,
  };
  for (const [side, cm] of Object.entries(walls)) {
    if (cm > 0) issues.push({ type: 'wall', side, cm });
  }
  for (const other of others) {
    const common = overlap(r, footprint(other));
    if (common) issues.push({ type: 'overlap', other, x: common.x, y: common.y });
  }
  if (item.height > room.height) {
    issues.push({ type: 'ceiling', cm: item.height - room.height });
  }
  return issues;
}

// Поворот на 90 градусов вокруг центра. rotated задаёт, какая сторона лежит
// вдоль X, flipped — развёрнут ли предмет на 180°: вместе это четыре положения.
export function rotate(item) {
  const { w, h } = footprint(item);
  return {
    ...item,
    rotated: !item.rotated,
    flipped: item.rotated ? !item.flipped : Boolean(item.flipped),
    x: Math.round(item.x + (w - h) / 2),
    y: Math.round(item.y + (h - w) / 2),
  };
}

// Ближайшее к текущему свободное положение на полу: { x, y, rotated } или null.
// Если место есть, предмет можно придвинуть влево и вверх до стены или соседа,
// поэтому достаточно проверить края стен и соседей. Высота здесь не учитывается.
export function findPlace(item, room, others) {
  const blocks = others.map(footprint);
  let best = null;

  for (const rotated of [item.rotated, !item.rotated]) {
    const { w, h } = footprint({ ...item, rotated });
    const maxX = room.width - w;
    const maxY = room.length - h;
    if (maxX < 0 || maxY < 0) continue;

    const candidates = (current, size, max, edges) =>
      [...new Set([0, max, current, ...edges.flatMap(([start, end]) => [start - size, end])])]
        .filter((value) => value >= 0 && value <= max);

    const xs = candidates(item.x, w, maxX, blocks.map((b) => [b.x, b.x + b.w]));
    const ys = candidates(item.y, h, maxY, blocks.map((b) => [b.y, b.y + b.h]));

    for (const x of xs) {
      for (const y of ys) {
        const distance = (x - item.x) ** 2 + (y - item.y) ** 2;
        // Строгое сравнение: при равенстве остаётся текущий поворот.
        if (best && distance >= best.distance) continue;
        if (blocks.some((b) => overlap({ x, y, w, h }, b))) continue;
        best = { x, y, rotated, distance };
      }
    }
  }
  return best && { x: best.x, y: best.y, rotated: best.rotated };
}

// На сколько см уменьшить ширину ИЛИ длину, чтобы предмет поместился.
// null в поле — уменьшение только этой стороны не помогает.
export function shortage(item, room, others) {
  const minimalCut = (side) => {
    const fits = (cut) => findPlace({ ...item, [side]: item[side] - cut }, room, others) !== null;
    let low = 1;
    let high = item[side] - 1;
    if (high < low || !fits(high)) return null;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (fits(middle)) high = middle;
      else low = middle + 1;
    }
    return low;
  };
  return { width: minimalCut('width'), length: minimalCut('length') };
}
