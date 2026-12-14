import { load } from 'cheerio';

export function loadHtml(html) {
  return load(html || '');
}

export function text(el, $) {
  if (!el) return null;
  const v = ($(el).text() || '').replace(/\s+/g, ' ').trim();
  return v || null;
}

export function attr(el, name, $) {
  if (!el) return null;
  const v = $(el).attr(name);
  if (v == null) return null;
  const t = String(v).trim();
  return t || null;
}

export function absUrl(url, baseUrl) {
  if (!url) return null;
  try {
    return new URL(url, baseUrl).toString();
  } catch {
    return url;
  }
}

export function pickFirst(...vals) {
  for (const v of vals) {
    if (v !== null && v !== undefined && String(v).trim() !== '') return v;
  }
  return null;
}

export function cleanSynopsis(input) {
  if (!input) return null;
  const t = String(input)
    .replace(/\r/g, '')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t || null;
}

export function parseEpisodeNumber(input) {
  if (input == null) return null;
  const s = String(input);
  const m = s.match(/(?:episode|ep\.?|eps\.?)\s*(\d+(?:\.\d+)?)/i) || s.match(/\b(\d+(?:\.\d+)?)\b/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

export function uniqueBy(items, keyFn) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const k = keyFn(item);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

export function extractQuality(textValue) {
  if (!textValue) return null;
  const m = String(textValue).match(/(2160p|1440p|1080p|720p|576p|480p|360p|240p)/i);
  return m ? m[1].toLowerCase() : null;
}

export function inferFormatFromUrl(url) {
  if (!url) return null;
  const u = String(url).toLowerCase();
  if (u.includes('.m3u8')) return 'hls';
  if (u.includes('.mp4')) return 'mp4';
  if (u.includes('.mkv')) return 'mkv';
  if (u.includes('iframe') || u.includes('embed')) return 'embed';
  return null;
}

export function decodeHtmlEntities(str) {
  if (!str) return str;
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}
