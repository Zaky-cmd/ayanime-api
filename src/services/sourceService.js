import { SOURCES, getSourceConfig, SOURCE_IDS } from '../config/sources.js';
import { headRequest } from '../utils/http.js';
import * as otakudesu from '../scrapers/otakudesu.js';
import * as kuronime from '../scrapers/kuronime.js';
import * as animasu from '../scrapers/animasu.js';

export const scrapers = {
  otakudesu,
  kuronime,
  animasu
};

export function listSources() {
  return Object.values(SOURCES).map((s) => ({
    id: s.id,
    name: s.name,
    baseUrl: s.baseUrl,
    enabled: s.enabled,
    type: s.type,
    notes: s.notes
  }));
}

export function getScraper(sourceId) {
  return scrapers[sourceId] || null;
}

export function assertSource(sourceId) {
  const config = getSourceConfig(sourceId);
  if (!config) {
    const err = new Error(`Unknown source '${sourceId}'. Available: ${SOURCE_IDS.join(', ')}`);
    err.status = 400;
    throw err;
  }
  if (!config.enabled) {
    const err = new Error(`Source '${sourceId}' is disabled`);
    err.status = 400;
    throw err;
  }
  const scraper = getScraper(sourceId);
  if (!scraper) {
    const err = new Error(`No scraper implementation for source '${sourceId}'`);
    err.status = 500;
    throw err;
  }
  return { config, scraper };
}

export async function checkSource(sourceId) {
  const config = getSourceConfig(sourceId);
  if (!config) {
    return { id: sourceId, ok: false, error: 'Unknown source', checked_at: new Date().toISOString() };
  }
  const result = await headRequest(config.baseUrl);
  return {
    id: config.id,
    name: config.name,
    baseUrl: config.baseUrl,
    ok: result.ok,
    status: result.status,
    response_time_ms: result.responseTimeMs,
    checked_at: new Date().toISOString(),
    error: result.error || (result.ok ? null : `HTTP ${result.status}`)
  };
}

export async function checkAllSources() {
  const results = await Promise.all(SOURCE_IDS.map((id) => checkSource(id)));
  return {
    checked_at: new Date().toISOString(),
    sources: results
  };
}
