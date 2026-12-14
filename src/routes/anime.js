import { Router } from 'express';
import { listSources, checkAllSources } from '../services/sourceService.js';
import { getFromSource, getFromAllSources, searchAll } from '../services/animeService.js';
import { ok, fail } from '../utils/response.js';

const router = Router();

function send(res, payload) {
  const status = payload?.meta?.status || (payload.success ? 200 : 500);
  res.status(status).json(payload);
}

function requireUrl(req, res) {
  const url = req.query.url;
  if (!url || typeof url !== 'string') {
    res.status(400).json(fail(req.params.source || 'api', 'Query parameter "url" is required'));
    return null;
  }
  try {
    const u = new URL(url);
    if (!['http:', 'https:'].includes(u.protocol)) throw new Error('invalid protocol');
    return url;
  } catch {
    res.status(400).json(fail(req.params.source || 'api', 'Invalid url parameter'));
    return null;
  }
}

router.get('/sources', (req, res) => {
  res.json(ok('api', listSources()));
});

router.get('/status', async (req, res) => {
  try {
    const status = await checkAllSources();
    res.json(ok('api', status));
  } catch (err) {
    res.status(500).json(fail('api', err));
  }
});

// All-source aggregated endpoints
router.get('/latest', async (req, res) => {
  const ids = ['otakudesu', 'kuronime', 'animasu'];
  const results = await Promise.allSettled(ids.map(async (id) => ({ id, r: await getFromSource(id, 'getLatest', []) })));
  const data = []; const errors = [];
  for (const item of results) {
    if (item.status === 'fulfilled') {
      const { id, r } = item.value;
      if (r.success) data.push({ source: id, items: Array.isArray(r.data) ? r.data : (r.data?.items || r.data?.latest || []) });
      else { errors.push({ source: id, error: r.error }); data.push({ source: id, items: [], error: r.error }); }
    } else errors.push({ source: 'unknown', error: item.reason?.message || String(item.reason) });
  }
  res.json({ success: errors.length < ids.length, source: 'all', data, meta: { errors } });
});

router.get('/ongoing', async (req, res) => {
  const page = Number(req.query.page || 1);
  const results = await Promise.allSettled(['otakudesu', 'kuronime', 'animasu'].map(async (id) => {
    const r = await getFromSource(id, 'getOngoing', [page]);
    return { id, r };
  }));
  const data = [];
  const errors = [];
  for (const item of results) {
    if (item.status === 'fulfilled') {
      const { id, r } = item.value;
      if (r.success) data.push({ source: id, ...r.data });
      else { errors.push({ source: id, error: r.error }); data.push({ source: id, items: [], error: r.error }); }
    } else {
      errors.push({ source: 'unknown', error: item.reason?.message || String(item.reason) });
    }
  }
  res.json({ success: errors.length < 3, source: 'all', data, meta: { page, errors } });
});

router.get('/completed', async (req, res) => {
  const page = Number(req.query.page || 1);
  const ids = ['otakudesu', 'kuronime', 'animasu'];
  const results = await Promise.allSettled(ids.map(async (id) => ({ id, r: await getFromSource(id, 'getCompleted', [page]) })));
  const data = []; const errors = [];
  for (const item of results) {
    if (item.status === 'fulfilled') {
      const { id, r } = item.value;
      if (r.success) data.push({ source: id, ...r.data });
      else { errors.push({ source: id, error: r.error }); data.push({ source: id, items: [], error: r.error }); }
    } else errors.push({ source: 'unknown', error: item.reason?.message || String(item.reason) });
  }
  res.json({ success: errors.length < ids.length, source: 'all', data, meta: { page, errors } });
});

router.get('/popular', async (req, res) => {
  const ids = ['otakudesu', 'kuronime', 'animasu'];
  const results = await Promise.allSettled(ids.map(async (id) => ({ id, r: await getFromSource(id, 'getPopular', []) })));
  const data = []; const errors = [];
  for (const item of results) {
    if (item.status === 'fulfilled') {
      const { id, r } = item.value;
      if (r.success) data.push({ source: id, ...(Array.isArray(r.data) ? { items: r.data } : r.data) });
      else { errors.push({ source: id, error: r.error }); data.push({ source: id, items: [], error: r.error }); }
    } else errors.push({ source: 'unknown', error: item.reason?.message || String(item.reason) });
  }
  res.json({ success: errors.length < ids.length, source: 'all', data, meta: { errors } });
});

router.get('/home', async (req, res) => {
  const ids = ['otakudesu', 'kuronime', 'animasu'];
  const results = await Promise.allSettled(ids.map(async (id) => ({ id, r: await getFromSource(id, 'getHome', []) })));
  const data = []; const errors = [];
  for (const item of results) {
    if (item.status === 'fulfilled') {
      const { id, r } = item.value;
      if (r.success) data.push({ source: id, ...(r.data && typeof r.data === 'object' ? r.data : { items: r.data }) });
      else { errors.push({ source: id, error: r.error }); data.push({ source: id, error: r.error }); }
    } else errors.push({ source: 'unknown', error: item.reason?.message || String(item.reason) });
  }
  res.json({ success: errors.length < ids.length, source: 'all', data, meta: { errors } });
});

router.get('/search', async (req, res) => {
  const q = req.query.q;
  if (!q || typeof q !== 'string') return res.status(400).json(fail('api', 'Query parameter "q" is required'));
  const page = Number(req.query.page || 1);
  const result = await searchAll(q, { page });
  res.json(result);
});

// Per-source endpoints
router.get('/:source/latest', async (req, res) => {
  const { source } = req.params;
  send(res, await getFromSource(source, 'getLatest', []));
});

router.get('/:source/ongoing', async (req, res) => {
  const { source } = req.params;
  const page = Number(req.query.page || 1);
  send(res, await getFromSource(source, 'getOngoing', [page]));
});

router.get('/:source/completed', async (req, res) => {
  const { source } = req.params;
  const page = Number(req.query.page || 1);
  send(res, await getFromSource(source, 'getCompleted', [page]));
});

router.get('/:source/popular', async (req, res) => {
  const { source } = req.params;
  send(res, await getFromSource(source, 'getPopular', []));
});

router.get('/:source/home', async (req, res) => {
  const { source } = req.params;
  send(res, await getFromSource(source, 'getHome', []));
});

router.get('/:source/search', async (req, res) => {
  const { source } = req.params;
  const q = req.query.q;
  if (!q || typeof q !== 'string') return res.status(400).json(fail(source, 'Query parameter "q" is required'));
  const page = Number(req.query.page || 1);
  send(res, await getFromSource(source, 'search', [q, page]));
});

router.get('/:source/detail', async (req, res) => {
  const { source } = req.params;
  const url = requireUrl(req, res);
  if (!url) return;
  send(res, await getFromSource(source, 'getAnimeDetail', [url]));
});

router.get('/:source/episode', async (req, res) => {
  const { source } = req.params;
  const url = requireUrl(req, res);
  if (!url) return;
  const resolve = String(req.query.resolve || '').toLowerCase() === 'true';
  send(res, await getFromSource(source, 'getEpisodeDetail', [url, { resolve }]));
});

// Convenience: /detail?url=...&source=otakudesu
router.get('/detail', async (req, res) => {
  const source = req.query.source;
  const url = requireUrl(req, res);
  if (!url) return;
  if (!source || typeof source !== 'string') return res.status(400).json(fail('api', 'Query parameter "source" is required (otakudesu|kuronime|animasu)'));
  send(res, await getFromSource(source, 'getAnimeDetail', [url]));
});

router.get('/episode', async (req, res) => {
  const source = req.query.source;
  const url = requireUrl(req, res);
  if (!url) return;
  if (!source || typeof source !== 'string') return res.status(400).json(fail('api', 'Query parameter "source" is required (otakudesu|kuronime|animasu)'));
  send(res, await getFromSource(source, 'getEpisodeDetail', [url]));
});

export default router;
