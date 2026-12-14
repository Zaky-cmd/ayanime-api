import { fetchText } from '../utils/http.js';
import { getSourceConfig, SOURCE_IDS } from './sourceService.js';

/**
 * API Discovery module.
 * Checks common public hints (robots.txt, sitemap, wp-json, obvious JSON endpoints)
 * and records what is actually observable. It does NOT bypass protections.
 */
export async function discoverSource(sourceId) {
  const config = getSourceConfig(sourceId);
  if (!config) return { source: sourceId, ok: false, error: 'Unknown source' };

  const base = config.baseUrl;
  const checks = [];
  const probe = async (name, path, options = {}) => {
    const url = new URL(path, base).toString();
    try {
      const text = await fetchText(url, { timeout: options.timeout ?? 10000, headers: options.headers || {} });
      const trimmed = text.trim();
      const isJson = trimmed.startsWith('{') || trimmed.startsWith('[');
      let parsed = null;
      if (isJson) {
        try { parsed = JSON.parse(trimmed); } catch { /* not json */ }
      }
      checks.push({
        name,
        url,
        ok: true,
        content_type_hint: isJson ? 'json' : (trimmed.startsWith('<?xml') ? 'xml' : 'html/text'),
        json: !!parsed,
        sample_keys: parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? Object.keys(parsed).slice(0, 12) : null
      });
    } catch (err) {
      checks.push({ name, url, ok: false, error: err.message, status: err.status ?? null });
    }
  };

  await probe('robots.txt', '/robots.txt');
  await probe('sitemap.xml', '/sitemap.xml');
  if (sourceId === 'animasu') {
    await probe('wp-json', '/wp-json/');
  }
  if (sourceId === 'otakudesu') {
    await probe('wp-json', '/wp-json/');
  }
  if (sourceId === 'kuronime') {
    // robots disallows /api/; we record that and do not probe /api/
    checks.push({ name: 'api_policy', url: new URL('/robots.txt', base).toString(), ok: true, note: 'robots.txt disallows /api/. No /api/ probing performed.' });
  }

  return {
    source: sourceId,
    baseUrl: base,
    checked_at: new Date().toISOString(),
    findings: checks,
    conclusion: summarize(sourceId, checks)
  };
}

function summarize(sourceId, checks) {
  const jsonHits = checks.filter(c => c.json);
  if (sourceId === 'kuronime') {
    return 'No public JSON API endpoint was used. Site is an Inertia.js app; data is embedded in page HTML (data-page script) and can be parsed from public pages. robots.txt disallows /api/.';
  }
  if (jsonHits.length) {
    return `Found JSON-capable public endpoints: ${jsonHits.map(c => c.name).join(', ')}. Scraper may use HTML parsing as primary/most reliable source.`;
  }
  return 'No obvious public JSON API discovered. HTML parsing is used.';
}

export async function discoverAll() {
  const results = [];
  for (const id of SOURCE_IDS) {
    results.push(await discoverSource(id));
  }
  return { checked_at: new Date().toISOString(), results };
}
