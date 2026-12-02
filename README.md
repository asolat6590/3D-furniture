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
- `public/js/app.js`, `i18n.js` — интерфейс RU/EN.
