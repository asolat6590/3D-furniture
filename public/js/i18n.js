const dictionaries = {
  ru: {
    title: 'Мебель на заказ: планировщик комнаты',
    room: 'Комната, см',
    newItem: 'Новый предмет, см',
    catalog: 'Каталог',
    width: 'Ширина',
    length: 'Длина',
    height: 'Высота',
    add: 'Добавить в комнату',
    inRoom: 'В комнате',
    empty: 'Пока пусто.',
    rotate: 'Повернуть (R)',
    find: 'Найти место',
    remove: 'Удалить',
    hint: 'Перетаскивайте мебель мышью. R — поворот на 90°, Delete — удалить.',
    cm: 'см',
    enter: 'Войти в комнату (3D)',
    exit: 'Выйти (Esc)',
    personHeight: 'Ваш рост, см',
    aim: 'Наведите крестик в центре на предмет.',
    turned: ({ name }) => `${name}: повёрнут на 90°.`,
    hint3d: 'W A S D — ходить, мышь с зажатой кнопкой или ← → — осмотреться, Shift — быстрее, R — повернуть предмет под крестиком.',
    noWebgl: '3D недоступно: браузер не поддерживает WebGL.',
    invalid: ({ min, max }) => `Введите целые числа от ${min} до ${max} см.`,
    catalogError: 'Не удалось загрузить каталог. Обновите страницу.',
    wall: ({ name, side, cm }) => `${name}: выходит за ${{ left: 'левую', right: 'правую', top: 'верхнюю', bottom: 'нижнюю' }[side]} стену на ${cm} см.`,
    overlap: ({ name, other, x, y }) => `${name}: пересекается с «${other}» (на ${x} × ${y} см).`,
    ceiling: ({ name, cm }) => `${name}: выше потолка на ${cm} см.`,
    found: ({ name }) => `${name}: место найдено.`,
    already: ({ name }) => `${name}: уже стоит свободно.`,
    tooTall: ({ name, cm }) => `${name}: выше потолка на ${cm} см, перестановка не поможет. Уменьшите высоту.`,
    noSpace: ({ name, width, length }) => {
      const options = [width && `ширину на ${width} см`, length && `длину на ${length} см`].filter(Boolean);
      return options.length
        ? `${name}: места нет. Уменьшите ${options.join(' или ')}.`
        : `${name}: места нет. Уменьшить только одну сторону недостаточно: уменьшите обе или освободите место.`;
    },
  },
  en: {
    title: 'Custom furniture: room planner',
    room: 'Room, cm',
    newItem: 'New item, cm',
    catalog: 'Catalog',
    width: 'Width',
    length: 'Length',
    height: 'Height',
    add: 'Add to room',
    inRoom: 'In the room',
    empty: 'Nothing yet.',
    rotate: 'Rotate (R)',
    find: 'Find a place',
    remove: 'Delete',
    hint: 'Drag furniture with the mouse. R rotates by 90°, Delete removes.',
    cm: 'cm',
    enter: 'Enter the room (3D)',
    exit: 'Exit (Esc)',
    personHeight: 'Your height, cm',
    aim: 'Point the cross in the centre at an item.',
    turned: ({ name }) => `${name}: rotated by 90°.`,
    hint3d: 'W A S D to walk, drag with the mouse or ← → to look around, Shift to go faster, R to rotate the item under the cross.',
    noWebgl: '3D is unavailable: this browser does not support WebGL.',
    invalid: ({ min, max }) => `Enter whole numbers from ${min} to ${max} cm.`,
    catalogError: 'Could not load the catalog. Reload the page.',
    wall: ({ name, side, cm }) => `${name}: goes past the ${side} wall by ${cm} cm.`,
    overlap: ({ name, other, x, y }) => `${name}: overlaps “${other}” (by ${x} × ${y} cm).`,
    ceiling: ({ name, cm }) => `${name}: ${cm} cm taller than the ceiling.`,
    found: ({ name }) => `${name}: place found.`,
    already: ({ name }) => `${name}: already placed without conflicts.`,
    tooTall: ({ name, cm }) => `${name}: ${cm} cm taller than the ceiling, moving it will not help. Reduce the height.`,
    noSpace: ({ name, width, length }) => {
      const options = [width && `the width by ${width} cm`, length && `the length by ${length} cm`].filter(Boolean);
      return options.length
        ? `${name}: no space. Reduce ${options.join(' or ')}.`
        : `${name}: no space. Reducing one side is not enough: reduce both or free up room.`;
    },
  },
};

export let lang = 'ru';

export function setLang(next) {
  lang = next;
}

export function t(key, params) {
  const entry = dictionaries[lang][key];
  return typeof entry === 'function' ? entry(params) : entry;
}
