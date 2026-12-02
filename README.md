# Мебель на заказ: планировщик комнаты

## Запуск

```powershell
npm install
```

```powershell
npm start
```

Откройте http://localhost:3000. Порт меняется переменной `PORT`.

## Тесты

```powershell
npm test
```

## Устройство

- `catalog.json` — каталог мебели (см), перечитывается при каждом запросе.
- `orders.json` — заявки, появятся на следующем этапе.
- `public/js/geometry.js` — проверки, поворот, поиск места.
- `public/js/plan.js` — Canvas и перетаскивание.
- `public/js/scene.js`, `view3d.js` — 3D-вид на WebGL: формы мебели и ходьба по комнате.
- `public/js/openings.js` — окна и проёмы в стенах.
- `public/js/mesh.js`, `landscape.js` — вершины комнаты, мебели и пейзажа.
- `public/js/presets.js` — базовые наборы мебели по комнатам и их расстановка.
- `public/js/app.js`, `i18n.js` — интерфейс RU/EN.
