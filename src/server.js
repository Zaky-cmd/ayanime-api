import express from 'express';
import cors from 'cors';
import animeRouter from './routes/anime.js';
import { ok, fail } from './utils/response.js';
import { rateLimit } from './utils/rateLimit.js';

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use(rateLimit({ windowMs: 60_000, max: 90 }));

// Basic request log
app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  next();
});

app.get('/', (_req, res) => {
  res.json(ok('api', {
    name: 'Anime Scraper API Engine',
    version: '1.0.0',
    endpoints: {
      sources: '/api/anime/sources',
      status: '/api/status',
      latest: '/api/anime/latest',
      ongoing: '/api/anime/ongoing',
      completed: '/api/anime/completed',
      popular: '/api/anime/popular',
      search: '/api/anime/search?q=naruto',
      detail: '/api/anime/detail?source=otakudesu&url=...',
      episode: '/api/anime/episode?source=otakudesu&url=...',
      perSource: {
        latest: '/api/anime/:source/latest',
        ongoing: '/api/anime/:source/ongoing',
        completed: '/api/anime/:source/completed',
        popular: '/api/anime/:source/popular',
        search: '/api/anime/:source/search?q=naruto',
        detail: '/api/anime/:source/detail?url=...',
        episode: '/api/anime/:source/episode?url=...'
      }
    },
    sources: ['otakudesu', 'kuronime', 'animasu']
  }));
});

app.use('/api/anime', animeRouter);
app.get('/api/status', (req, res, next) => {
  // delegate to router mounted under /api/anime? easier to handle directly
  // forward by calling anime router's status path is not mounted here; add a simple redirect-style handler
  req.url = '/status';
  animeRouter(req, res, next);
});

app.use((req, res) => {
  res.status(404).json(fail('api', `Not found: ${req.method} ${req.originalUrl}`));
});

app.use((err, _req, res, _next) => {
  console.error('[error]', err);
  const status = err.status || 500;
  res.status(status).json(fail('api', err.message || 'Internal server error'));
});

const server = app.listen(PORT, () => {
  console.log(`Anime Scraper API Engine running on http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err?.code === 'EADDRINUSE') {
    console.error(`[error] Port ${PORT} is already in use. Stop the other process or run with a different port, e.g. PORT=${PORT + 1} npm start`);
    process.exit(1);
  }
  console.error('[error]', err);
  process.exit(1);
});
