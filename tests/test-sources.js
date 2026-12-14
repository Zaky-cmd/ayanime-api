/**
 * Basic smoke tests against live sources.
 * These tests hit real websites and may fail if the site is down/changed.
 * No fake data is produced to force passes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as otakudesu from '../src/scrapers/otakudesu.js';
import * as kuronime from '../src/scrapers/kuronime.js';
import * as animasu from '../src/scrapers/animasu.js';
import { checkAllSources } from '../src/services/sourceService.js';
import { discoverAll } from '../src/services/discoveryService.js';

function isUrl(v) {
  return typeof v === 'string' && /^https?:\/\//.test(v);
}

test('status check returns source entries', async () => {
  const res = await checkAllSources();
  assert.ok(Array.isArray(res.sources));
  assert.equal(res.sources.length, 3);
  for (const s of res.sources) {
    assert.ok(s.id);
    assert.equal(typeof s.response_time_ms, 'number');
  }
});

test('discovery runs without throwing', async () => {
  const res = await discoverAll();
  assert.ok(Array.isArray(res.results));
  assert.equal(res.results.length, 3);
});

test('otakudesu home returns ongoing items', async () => {
  const home = await otakudesu.getHome();
  assert.ok(Array.isArray(home.ongoing));
  assert.ok(home.ongoing.length > 0, 'expected ongoing items');
  const item = home.ongoing[0];
  assert.ok(item.title);
  assert.ok(isUrl(item.url));
});

test('otakudesu search returns results', async () => {
  const res = await otakudesu.search('naruto');
  assert.ok(Array.isArray(res.items));
  assert.ok(res.items.length > 0, 'expected search results');
  assert.ok(res.items[0].url.includes('/anime/'));
});

test('otakudesu detail + episode', async () => {
  const search = await otakudesu.search('naruto');
  const animeUrl = search.items[0].url;
  const detail = await otakudesu.getAnimeDetail(animeUrl);
  assert.ok(detail.title);
  assert.ok(Array.isArray(detail.episodes));
  assert.ok(detail.episodes.length > 0, 'expected episodes');
  const ep = await otakudesu.getEpisodeDetail(detail.episodes[0].url);
  assert.ok(ep.title);
  assert.ok(Array.isArray(ep.streams));
  // streams may be empty if site markup changed, but structure must exist
});

test('kuronime ongoing returns items', async () => {
  const res = await kuronime.getOngoing(1);
  assert.ok(Array.isArray(res.items));
  assert.ok(res.items.length > 0);
  assert.ok(isUrl(res.items[0].url));
});

test('kuronime search returns naruto results', async () => {
  const res = await kuronime.search('naruto');
  assert.ok(Array.isArray(res.items));
  assert.ok(res.items.length > 0);
  assert.ok(res.items.some(i => /naruto/i.test(i.title || '')));
});

test('kuronime detail returns episodes', async () => {
  const search = await kuronime.search('black clover');
  const url = search.items[0].url;
  const detail = await kuronime.getAnimeDetail(url);
  assert.ok(detail.title);
  assert.ok(Array.isArray(detail.episodes));
});

test('animasu ongoing returns items', async () => {
  const res = await animasu.getOngoing(1);
  assert.ok(Array.isArray(res.items));
  assert.ok(res.items.length > 0);
  assert.ok(isUrl(res.items[0].url));
});

test('animasu search returns results', async () => {
  const res = await animasu.search('naruto');
  assert.ok(Array.isArray(res.items));
  assert.ok(res.items.length > 0);
});

test('animasu detail returns episodes', async () => {
  const search = await animasu.search('boruto');
  const url = search.items.find(i => (i.url || '').includes('/anime/'))?.url || search.items[0].url;
  const detail = await animasu.getAnimeDetail(url);
  assert.ok(detail.title);
  assert.ok(Array.isArray(detail.episodes));
  assert.ok(detail.episodes.length > 0);
});
