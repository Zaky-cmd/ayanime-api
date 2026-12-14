const store = new Map();

export function cacheGet(key) {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

export function cacheSet(key, value, ttlMs = Number(process.env.CACHE_TTL_MS || 300000)) {
  store.set(key, { value, expiresAt: Date.now() + Math.max(1000, ttlMs) });
  return value;
}

export async function cacheWrap(key, ttlMs, fn) {
  const cached = cacheGet(key);
  if (cached !== null) return { value: cached, cached: true };
  const value = await fn();
  cacheSet(key, value, ttlMs);
  return { value, cached: false };
}

export function cacheClear() {
  store.clear();
}

export function cacheStats() {
  const now = Date.now();
  let active = 0;
  for (const [, v] of store) if (v.expiresAt > now) active++;
  return { entries: active };
}
