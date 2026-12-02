// Состояние страницы и связка интерфейса с планом.
import { findPlace, rotate, shortage, validate } from './geometry.js';
import { lang, setLang, t } from './i18n.js';
import { MAX_WINDOWS, WALLS, wallLength, windowIssues } from './openings.js';
import { createPlan } from './plan.js';
import { furnish, missingFromPreset } from './presets.js';
import { createView3d } from './view3d.js';

const $ = (selector) => document.querySelector(selector);
const roomForm = $('#room-form');
const addForm = $('#add-form');
const editForm = $('#edit-form');
const SIZES = ['width', 'length', 'height'];
// Поля берутся через namedItem: form.elements.length — это число полей, а не поле «Длина».

const state = {
  room: { width: 400, length: 300, height: 270 },
  items: [],
  selectedId: null,
  roomType: 'bedroom',
  windows: [{ id: 1, number: 1, wall: 'top', offset: 130, width: 140, height: 130, sill: 90 }],
  notice: null, // { key, params, itemId, bad } — переводится при отрисовке
};
let catalog = [];
let nextId = 1;
let catalogFailed = false;

const selected = () => state.items.find((item) => item.id === state.selectedId);
const othersFor = (item) => state.items.filter((other) => other.id !== item.id);

// «Стул», «Стул 2», ... — номер различает одинаковые предметы.
function nameOf(item) {
  const name = item.type.name[lang];
  return item.number > 1 ? `${name} ${item.number}` : name;
}

const badIds = () => new Set(state.items.filter((i) => validate(i, state.room, othersFor(i)).length).map((i) => i.id));

const plan = createPlan($('#plan'), {
  getScene: () => ({
    room: state.room,
    items: state.items,
    windows: state.windows,
    badWindowIds: new Set(state.windows.filter((w) => issuesOfWindow(w).length).map((w) => w.id)),
    selectedId: state.selectedId,
    badIds: badIds(),
    label: nameOf,
    unit: t('cm'),
  }),
  onSelect: (id) => select(id),
  onWindowMove: (id, wall, offset) => {
    const win = state.windows.find((candidate) => candidate.id === id);
    if (win.wall === wall && win.offset === offset) return;
    Object.assign(win, { wall, offset });
    fillWindows();
    render();
  },
  onMove: (id, x, y) => {
    const item = state.items.find((candidate) => candidate.id === id);
    if (item.x === x && item.y === y) return;
    Object.assign(item, { x, y });
    state.notice = null;
    render();
  },
});

const view3d = createView3d($('#view3d'), {
  getScene: () => ({
    room: state.room, roomType: state.roomType, items: state.items, badIds: badIds(), windows: state.windows,
  }),
  getText: (key) => t(key),
  // Поворот из 3D меняет и план. Возвращает сообщение для 3D-вида.
  onRotate: (item) => {
    if (!item) return t('aim');
    state.selectedId = item.id;
    fillEditForm();
    rotateSelected();
    return [t('turned', { name: nameOf(item) }), ...issuesOf(item)].join(' ');
  },
});

// Режим просмотра: 'plan', '3d' или 'split'.
function setMode(mode) {
  $('.view-plan').hidden = mode === '3d';
  $('.views').classList.toggle('split', mode === 'split');
  if (mode === 'plan') view3d.hide();
  else view3d.show();
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  }
  plan.redraw();
}

for (const button of document.querySelectorAll('[data-mode]')) {
  button.addEventListener('click', () => setMode(button.dataset.mode));
}

$('#person').addEventListener('input', () => {
  const input = $('#person');
  const height = Number(input.value);
  const valid = Number.isInteger(height) && height >= 80 && height <= 230;
  input.setAttribute('aria-invalid', String(!valid));
  Object.assign($('#person-error').dataset, valid ? { min: '', max: '' } : { min: 80, max: 230 });
  translateError($('#person-error'));
  if (valid) view3d.setPersonHeight(height);
});

const windowName = (win) => t('window', { number: win.number });
const issuesOfWindow = (win) => windowIssues(win, state.room, state.windows.filter((o) => o !== win));

const WINDOW_FIELDS = [
  ['offset', 'offset', 0], ['width', 'width', 20], ['height', 'height', 20], ['sill', 'sill', 0],
];

// Строки списка окон создаются заново при добавлении, удалении и смене языка.
function renderWindows() {
  const element = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const label = (text, control) => element('label', {}, element('span', { textContent: text }), control);

  $('#windows').replaceChildren(...state.windows.map((win) => {
    const wall = element('select', { name: 'wall' }, ...WALLS.map((side) => new Option(t(side), side)));
    wall.addEventListener('change', () => {
      win.wall = wall.value;
      win.offset = Math.max(0, Math.min(win.offset, wallLength(win.wall, state.room) - win.width));
      fillWindows();
      render();
    });
    const inputs = WINDOW_FIELDS.map(([key, text, min]) => {
      const input = element('input', { name: key, type: 'number', min, max: 2000, step: 1 });
      input.addEventListener('input', () => {
        const value = Number(input.value);
        const ok = input.value !== '' && Number.isInteger(value) && value >= min && value <= 2000;
        input.setAttribute('aria-invalid', String(!ok));
        if (!ok) return;
        win[key] = value;
        render();
      });
      return label(t(text), input);
    });
    const remove = element('button', { type: 'button', textContent: t('removeWindow') });
    remove.addEventListener('click', () => {
      state.windows = state.windows.filter((other) => other !== win);
      renderWindows();
      render();
    });
    const row = element('li', {},
      element('strong', { textContent: windowName(win) }),
      label(t('wallName'), wall),
      element('div', { className: 'sizes' }, ...inputs),
      remove);
    row.dataset.id = win.id;
    return row;
  }));
  $('#add-window').disabled = state.windows.length >= MAX_WINDOWS;
  fillWindows();
}

function fillWindows() {
  for (const row of $('#windows').children) {
    const win = state.windows.find((candidate) => candidate.id === Number(row.dataset.id));
    for (const control of row.querySelectorAll('input, select')) {
      control.value = win[control.name];
      control.removeAttribute('aria-invalid');
    }
  }
}

$('#add-window').addEventListener('click', () => {
  if (state.windows.length >= MAX_WINDOWS) return;
  const number = Math.max(0, ...state.windows.map((w) => w.number)) + 1;
  // Новое окно ставится на свободную стену, чтобы не накладываться на другие.
  const wall = WALLS.find((side) => state.windows.every((w) => w.wall !== side)) ?? WALLS[state.windows.length % WALLS.length];
  const width = Math.min(120, wallLength(wall, state.room));
  state.windows.push({
    id: Math.max(0, ...state.windows.map((w) => w.id)) + 1,
    number,
    wall,
    width,
    offset: Math.round((wallLength(wall, state.room) - width) / 2),
    height: Math.min(130, state.room.height),
    sill: Math.max(0, Math.min(90, state.room.height - 130)),
  });
  renderWindows();
  render();
});

// Читает три размера из формы; при ошибке показывает её и возвращает null.
function readSizes(form, errorBox, min, max) {
  const values = {};
  let valid = true;
  for (const key of SIZES) {
    const value = Number(form.elements.namedItem(key).value);
    const ok = Number.isInteger(value) && value >= min && value <= max;
    form.elements.namedItem(key).setAttribute('aria-invalid', String(!ok));
    valid &&= ok;
    values[key] = value;
  }
  errorBox.dataset.min = valid ? '' : min;
  errorBox.dataset.max = valid ? '' : max;
  translateError(errorBox);
  return valid ? values : null;
}

function translateError(box) {
  const { min, max } = box.dataset;
  box.textContent = min ? t('invalid', { min, max }) : '';
}

function fillEditForm() {
  const item = selected();
  if (!item) return;
  for (const key of SIZES) {
    editForm.elements.namedItem(key).value = item[key];
    editForm.elements.namedItem(key).removeAttribute('aria-invalid');
  }
  $('#edit-error').dataset.min = '';
  translateError($('#edit-error'));
}

function select(id) {
  if (state.selectedId === id) return;
  state.selectedId = id;
  fillEditForm();
  render();
}

// Переставляет предмет в свободное место или объясняет, почему не вышло.
function place(item) {
  const name = () => nameOf(item);
  const spot = findPlace(item, state.room, othersFor(item));
  const tooTall = item.height - state.room.height;
  const moved = spot && (spot.x !== item.x || spot.y !== item.y || spot.rotated !== item.rotated);
  if (spot) Object.assign(item, spot);

  if (tooTall > 0) return { key: 'tooTall', params: { cm: tooTall }, name, bad: true };
  if (!spot) return { key: 'noSpace', params: shortage(item, state.room, othersFor(item)), name, bad: true };
  return { key: moved ? 'found' : 'already', params: {}, name, bad: false };
}

function renderList() {
  const list = $('#items');
  // Кнопки переиспользуются, чтобы не терять фокус клавиатуры.
  while (list.children.length > state.items.length) list.lastElementChild.remove();
  state.items.forEach((item, index) => {
    if (!list.children[index]) {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.addEventListener('click', () => select(Number(button.dataset.id)));
      li.append(button);
      list.append(li);
    }
    const button = list.children[index].firstElementChild;
    button.dataset.id = item.id;
    button.textContent = `${nameOf(item)} — ${item.width} × ${item.length} × ${item.height} ${t('cm')}`;
    button.classList.toggle('selected', item.id === state.selectedId);
    button.classList.toggle('bad', validate(item, state.room, othersFor(item)).length > 0);
  });
  $('#empty').hidden = state.items.length > 0;
  editForm.hidden = !selected();
}

const issuesOf = (item) => validate(item, state.room, othersFor(item)).map((issue) =>
  t(issue.type, { ...issue, name: nameOf(item), other: issue.other && nameOf(issue.other) }));

function renderAlerts() {
  const messages = [
    ...state.items.flatMap(issuesOf),
    ...state.windows.flatMap((win) =>
      issuesOfWindow(win).map((issue) => t(issue.type, { ...issue, name: windowName(win) }))),
  ];

  const list = $('#alerts');
  // Не переписываем без изменений, чтобы экранный диктор не повторял одно и то же.
  if (list.textContent !== messages.join('')) {
    list.replaceChildren(...messages.map((message) => {
      const li = document.createElement('li');
      li.textContent = message;
      return li;
    }));
  }

  const notice = $('#notice');
  const { notice: current } = state;
  // params и name могут быть функциями, чтобы названия переводились вместе с языком.
  const params = typeof current?.params === 'function' ? current.params() : current?.params;
  const text = catalogFailed
    ? t('catalogError')
    : current ? t(current.key, { ...params, name: current.name?.() }) : '';
  if (notice.textContent !== text) notice.textContent = text;
  notice.classList.toggle('bad', catalogFailed || Boolean(current?.bad));
}

function render() {
  renderList();
  renderAlerts();
  plan.redraw();
  view3d.update();
}

const ROOM_TYPES = ['living', 'bedroom', 'kitchen', 'bathroom', 'toilet', 'children', 'office', 'hallway', 'balcony'];

function renderRoomTypes() {
  roomForm.elements.type.replaceChildren(...ROOM_TYPES.map((type) => new Option(t(type), type)));
  roomForm.elements.type.value = state.roomType;
}

// В списке только мебель, подходящая выбранной комнате.
function renderCatalog() {
  const options = addForm.elements.type;
  const current = options.value;
  const suitable = catalog.filter((entry) => entry.rooms.includes(state.roomType));
  options.replaceChildren(...suitable.map((entry) => new Option(entry.name[lang], entry.id)));
  if (suitable.some((entry) => entry.id === current)) options.value = current;
}

function fillSizesFromCatalog() {
  const entry = catalog.find((candidate) => candidate.id === addForm.elements.type.value);
  if (!entry) return;
  for (const key of SIZES) addForm.elements.namedItem(key).value = entry[key];
}

function applyLang(next) {
  setLang(next);
  document.documentElement.lang = next;
  document.title = t('title');
  for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
  for (const button of document.querySelectorAll('[data-lang]')) {
    button.classList.toggle('active', button.dataset.lang === next);
  }
  document.querySelectorAll('.error').forEach(translateError);
  for (const group of document.querySelectorAll('[data-i18n-label]')) {
    group.setAttribute('aria-label', t(group.dataset.i18nLabel));
  }
  renderRoomTypes();
  renderCatalog();
  renderWindows();
  view3d.relabel();
  render();
}

function newItem(type, sizes) {
  const numbers = state.items.filter((item) => item.type.id === type.id).map((item) => item.number);
  return { id: nextId++, type, number: Math.max(0, ...numbers) + 1, ...sizes, x: 0, y: 0, rotated: false };
}

// Добавляет недостающие предметы набора; уже стоящая мебель не меняется.
function addPreset() {
  const types = missingFromPreset(state.roomType, state.items)
    .map((id) => catalog.find((entry) => entry.id === id))
    .filter(Boolean);
  if (!types.length) {
    if (catalog.length) state.notice = { key: 'presetFull', bad: false };
    render();
    return;
  }
  const wanted = types.map((type) => ({
    id: nextId++, type, number: 1, width: type.width, length: type.length, height: type.height,
    x: 0, y: 0, rotated: false,
  }));
  const { added, skipped } = furnish(state.room, state.windows, state.items, wanted);
  for (const item of added) {
    const numbers = state.items.filter((other) => other.type.id === item.type.id).map((other) => other.number);
    state.items.push({ ...item, number: Math.max(0, ...numbers) + 1 });
  }
  state.notice = skipped.length
    ? {
      key: 'presetSkipped',
      params: () => ({ count: added.length, list: skipped.map((item) => item.type.name[lang]).join(', ') }),
      bad: true,
    }
    : { key: 'presetDone', params: { count: added.length }, bad: false };
  render();
}

$('#preset').addEventListener('click', addPreset);

function rotateSelected() {
  const item = selected();
  if (!item) return;
  Object.assign(item, rotate(item));
  state.notice = null;
  render();
}

function removeSelected() {
  if (!selected()) return;
  state.items = othersFor(selected());
  state.selectedId = null;
  state.notice = null;
  render();
}

roomForm.addEventListener('submit', (event) => event.preventDefault());
roomForm.elements.type.addEventListener('change', () => {
  state.roomType = roomForm.elements.type.value;
  renderCatalog();
  fillSizesFromCatalog();
  render();
});
roomForm.addEventListener('input', (event) => {
  if (event.target.name === 'type') return;
  const sizes = readSizes(roomForm, $('#room-error'), 50, 2000);
  if (!sizes) return;
  state.room = sizes;
  state.notice = null;
  render();
});

addForm.elements.type.addEventListener('change', fillSizesFromCatalog);
addForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const type = catalog.find((entry) => entry.id === addForm.elements.type.value);
  const sizes = readSizes(addForm, $('#add-error'), 1, 2000);
  if (!type || !sizes) return;

  const item = newItem(type, sizes);
  state.items.push(item);
  const result = place(item);
  // О найденном месте при добавлении не сообщаем: это видно на плане.
  state.notice = result.bad ? result : null;
  state.selectedId = item.id;
  fillEditForm();
  render();
});

editForm.addEventListener('submit', (event) => event.preventDefault());
editForm.addEventListener('input', () => {
  const item = selected();
  const sizes = item && readSizes(editForm, $('#edit-error'), 1, 2000);
  if (!sizes) return;
  Object.assign(item, sizes);
  state.notice = null;
  render();
});

$('#rotate').addEventListener('click', rotateSelected);
$('#remove').addEventListener('click', removeSelected);
$('#find').addEventListener('click', () => {
  const item = selected();
  if (!item) return;
  state.notice = place(item);
  render();
});

document.addEventListener('keydown', (event) => {
  if (view3d.handleKey(event)) return;
  if (event.target.closest('input, select, textarea') || event.ctrlKey || event.metaKey || event.altKey) return;
  // event.code не зависит от раскладки: R работает и на русской.
  if (event.code === 'KeyR') rotateSelected();
  else if (event.code === 'Delete') removeSelected();
});

for (const button of document.querySelectorAll('[data-lang]')) {
  button.addEventListener('click', () => applyLang(button.dataset.lang));
}

applyLang('ru');
setMode('plan');

try {
  const response = await fetch('/api/catalog');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  catalog = await response.json();
  renderCatalog();
  fillSizesFromCatalog();
} catch (error) {
  console.error(error);
  catalogFailed = true;
  render();
}
