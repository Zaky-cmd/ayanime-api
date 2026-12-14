import axios from 'axios';
import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_TIMEOUT = Number(process.env.REQUEST_TIMEOUT_MS || 15000);
const DEFAULT_UA = process.env.USER_AGENT || 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_RETRIES = 2;

export const http = axios.create({
  timeout: DEFAULT_TIMEOUT,
  headers: {
    'User-Agent': DEFAULT_UA,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7'
  },
  maxRedirects: 5,
  validateStatus: (s) => s >= 200 && s < 400
});

function isRetryable(error) {
  const code = error?.code;
  const status = error?.response?.status;
  if (['ECONNABORTED', 'ETIMEDOUT', 'ECONNRESET', 'EAI_AGAIN', 'ENOTFOUND'].includes(code)) return true;
  if (status && [429, 500, 502, 503, 504].includes(status)) return true;
  return false;
}

export async function fetchText(url, options = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await http.get(url, {
        responseType: 'text',
        headers: { ...(options.headers || {}) },
        timeout: options.timeout ?? DEFAULT_TIMEOUT,
        signal: options.signal
      });
      return typeof res.data === 'string' ? res.data : String(res.data ?? '');
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_RETRIES && isRetryable(err)) {
        await delay(400 * (attempt + 1));
        continue;
      }
      break;
    }
  }
  const status = lastErr?.response?.status;
  const msg = status ? `Request failed (${status}) for ${url}` : `${lastErr?.message || 'Request failed'} for ${url}`;
  const e = new Error(msg);
  e.cause = lastErr;
  e.status = status;
  throw e;
}

export async function postForm(url, formObj, options = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const body = new URLSearchParams();
      for (const [k, v] of Object.entries(formObj || {})) body.set(k, String(v));
      const res = await http.post(url, body.toString(), {
        responseType: 'text',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          ...(options.headers || {})
        },
        timeout: options.timeout ?? DEFAULT_TIMEOUT
      });
      const data = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
      return data;
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_RETRIES && isRetryable(err)) {
        await delay(400 * (attempt + 1));
        continue;
      }
      break;
    }
  }
  const status = lastErr?.response?.status;
  const msg = status ? `POST failed (${status}) for ${url}` : `${lastErr?.message || 'POST failed'} for ${url}`;
  const e = new Error(msg);
  e.cause = lastErr;
  e.status = status;
  throw e;
}


export async function headRequest(url, options = {}) {
  const start = Date.now();
  try {
    const res = await http.head(url, {
      timeout: options.timeout ?? Math.min(DEFAULT_TIMEOUT, 10000),
      headers: { ...(options.headers || {}) },
      validateStatus: (s) => s >= 200 && s < 500
    });
    return { ok: res.status >= 200 && res.status < 400, status: res.status, responseTimeMs: Date.now() - start };
  } catch (err) {
    return { ok: false, status: err?.response?.status ?? null, responseTimeMs: Date.now() - start, error: err?.message || String(err) };
  }
}
