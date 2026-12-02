import express from 'express';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const app = express();
const port = process.env.PORT || 3000;
const publicDir = fileURLToPath(new URL('./public', import.meta.url));
const catalogFile = new URL('./catalog.json', import.meta.url);

app.use(express.static(publicDir));

// Каталог читается при каждом запросе: правки catalog.json видны без перезапуска.
app.get('/api/catalog', async (req, res) => {
  try {
    res.json(JSON.parse(await readFile(catalogFile, 'utf8')));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'catalog_unavailable' });
  }
});

// На Vercel приложение запускает сама платформа (public/ она раздаёт напрямую).
if (!process.env.VERCEL) app.listen(port, () => console.log(`http://localhost:${port}`));

export default app;
