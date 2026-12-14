import { cacheWrap } from './cacheService.js';
import { assertSource, scrapers } from './sourceService.js';
import { SOURCE_IDS } from '../config/sources.js';
import { ok, fail } from '../utils/response.js';

const TTL = Number(process.env.CACHE_TTL_MS || 300000);

function key(parts) {
  return parts.map(p => encodeURIComponent(String(p ?? ''))).join(':');
}

async function runSource(sourceId, fnName, args = [], options = {}) {
  const { scraper } = assertSource(sourceId);
  const fn = scraper[fnName];
  if (typeof fn !== 'function') {
    throw new Error(`Source '${sourceId}' does not support '${fnName}'`);
  }
  const cacheKey = key([sourceId, fnName, JSON.stringify(args)]);
  const { value, cached } = await cacheWrap(cacheKey, options.ttl ?? TTL, () => fn(...args));
  return { value, cached, sourceId };
}

export async function getFromSource(sourceId, fnName, args = [], options = {}) {
  try {
    const { value, cached } = await runSource(sourceId, fnName, args, options);
    return ok(sourceId, value, { cached });
  } catch (err) {
    return fail(sourceId, err, null, { status: err.status || 500 });
  }
}

export async function getFromAllSources(fnName, args = [], options = {}) {
  const results = await Promise.allSettled(SOURCE_IDS.map((id) => runSource(id, fnName, args, options)));
  const merged = [];
  const errors = [];
  results.forEach((r, i) => {
    const sourceId = SOURCE_IDS[i];
    if (r.status === 'fulfilled') {
      const data = r.value.value;
      const items = Array.isArray(data) ? data : (data?.items || data?.latest || data?.ongoing || data?.completed || []);
      if (Array.isArray(items)) {
        for (const item of items) merged.push({ ...item, source: sourceId });
      } else {
        // for detail/episode, keep as object
        merged.push({ source: sourceId, data });
      }
    } else {
      errors.push({ source: sourceId, error: r.reason?.message || String(r.reason) });
    }
  });
  return {
    success: errors.length < SOURCE_IDS.length,
    source: 'all',
    data: merged,
    meta: {
      sources_ok: SOURCE_IDS.length - errors.length,
      sources_failed: errors.length,
      errors
    }
  };
}

export async function searchAll(query, options = {}) {
  const results = await Promise.allSettled(SOURCE_IDS.map((id) => runSource(id, 'search', [query, options.page || 1], options)));
  const data = [];
  const errors = [];
  results.forEach((r, i) => {
    const sourceId = SOURCE_IDS[i];
    if (r.status === 'fulfilled') {
      const v = r.value.value;
      const items = v?.items || [];
      data.push({ source: sourceId, items: items.map(it => ({ ...it, source: sourceId })), pagination: { page: v?.page || 1, has_next_page: !!v?.has_next_page, next_page: v?.next_page ?? null } });
    } else {
      errors.push({ source: sourceId, error: r.reason?.message || String(r.reason) });
      data.push({ source: sourceId, items: [], error: r.reason?.message || String(r.reason) });
    }
  });
  return { success: errors.length < SOURCE_IDS.length, source: 'all', query, data, meta: { errors } };
}

export function resolveSource(id) {
  return assertSource(id);
}
