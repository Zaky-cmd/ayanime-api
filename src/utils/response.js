export function ok(source, data, meta = undefined) {
  const payload = { success: true, source, data };
  if (meta && typeof meta === 'object') payload.meta = meta;
  return payload;
}

export function fail(source, error, data = null, meta = undefined) {
  const payload = {
    success: false,
    source,
    error: normalizeError(error),
    data
  };
  if (meta && typeof meta === 'object') payload.meta = meta;
  return payload;
}

export function normalizeError(error) {
  if (!error) return 'Unknown error';
  if (typeof error === 'string') return error;
  if (error.message) return error.message;
  return String(error);
}
