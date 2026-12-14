import { fetchText } from '../utils/http.js';
import { loadHtml, text, attr, absUrl, cleanSynopsis, parseEpisodeNumber, uniqueBy, extractQuality, inferFormatFromUrl } from '../utils/parser.js';
import { SOURCES } from '../config/sources.js';

const BASE = SOURCES.animasu.baseUrl;
const SOURCE = 'animasu';

function parseCard($, el, extra = {}) {
  const a = $(el).find('a').first();
  const href = absUrl(attr(a, 'href', $), BASE);
  const title = text($(el).find('.tt, h2, .ntitle').first(), $) || attr($(el).find('img').first(), 'alt', $) || text(a, $);
  const poster = absUrl(attr($(el).find('img').first(), 'src', $) || attr($(el).find('img').first(), 'data-src', $), BASE);
  const episode = text($(el).find('.epx, .bt .ep, .sb').first(), $);
  const type = text($(el).find('.typez, .type').first(), $);
  const status = text($(el).find('.status, .sb').first(), $);
  return {
    title: title || null,
    poster: poster || null,
    url: href || null,
    episode: episode || null,
    episode_number: parseEpisodeNumber(episode),
    type: type || null,
    status: extra.status ?? (status || null)
  };
}

export async function getHome() {
  const html = await fetchText(BASE + '/');
  const $ = loadHtml(html);
  const items = [];
  $('.listupd .bs').each((_, el) => items.push(parseCard($, el)));
  // attempt to split by section headings
  const sections = [];
  $('.bixbox').each((_, box) => {
    const heading = text($(box).find('h2, h3, .releases h1').first(), $);
    const secItems = [];
    $(box).find('.bs').each((__, el) => secItems.push(parseCard($, el)));
    if (heading && secItems.length) sections.push({ heading, items: uniqueBy(secItems.filter(x=>x.url), x=>x.url) });
  });
  return {
    latest: uniqueBy(items.filter(x => x.url), x => x.url).slice(0, 30),
    sections
  };
}

export async function getOngoing(page = 1) {
  // animasu uses ?status=ongoing or /?status=&type=&order=update style; also has page param
  const url = page > 1 ? `${BASE}/page/${page}/?status=ongoing&order=update` : `${BASE}/?status=ongoing&order=update`;
  const html = await fetchText(url);
  const $ = loadHtml(html);
  const items = [];
  $('.listupd .bs').each((_, el) => items.push(parseCard($, el, { status: 'Ongoing' })));
  const next = $('.hpage .r, .pagination .next, a.next').first();
  return { items: uniqueBy(items.filter(x=>x.url), x=>x.url), page, has_next_page: next.length > 0, next_page: next.length > 0 ? page + 1 : null };
}

export async function getCompleted(page = 1) {
  const url = page > 1 ? `${BASE}/page/${page}/?status=completed&order=update` : `${BASE}/?status=completed&order=update`;
  const html = await fetchText(url);
  const $ = loadHtml(html);
  const items = [];
  $('.listupd .bs').each((_, el) => items.push(parseCard($, el, { status: 'Completed' })));
  const next = $('.hpage .r, .pagination .next, a.next').first();
  return { items: uniqueBy(items.filter(x=>x.url), x=>x.url), page, has_next_page: next.length > 0, next_page: next.length > 0 ? page + 1 : null };
}

export async function search(query, page = 1) {
  const url = page > 1
    ? `${BASE}/page/${page}/?s=${encodeURIComponent(query)}`
    : `${BASE}/?s=${encodeURIComponent(query)}`;
  const html = await fetchText(url);
  const $ = loadHtml(html);
  const items = [];
  $('.listupd .bs').each((_, el) => items.push(parseCard($, el)));
  const next = $('.hpage .r, .pagination .next, a.next').first();
  return { items: uniqueBy(items.filter(x=>x.url), x=>x.url), page, has_next_page: next.length > 0, next_page: next.length > 0 ? page + 1 : null, query };
}

export async function getAnimeDetail(animeUrl) {
  const html = await fetchText(animeUrl);
  const $ = loadHtml(html);
  const title = text($('.infox h1, h1.entry-title').first(), $);
  const poster = absUrl(attr($('.bigcontent .thumb img, .thumb img').first(), 'src', $), BASE);
  const synopsis = cleanSynopsis(text($('.bixbox.synp .entry-content, .entry-content[itemprop="description"], .sinopc').first(), $));
  const info = {};
  $('.infox .spe span, .infodetail ul li, .spe span').each((_, el) => {
    const raw = $(el).text().replace(/\s+/g, ' ').trim();
    const m = raw.match(/^([^:]+):\s*(.*)$/);
    if (m) info[m[1].trim().toLowerCase()] = m[2].trim();
  });
  const genres = [];
  $('.genxed a, .infox .spe span:contains("Genres") a, .infox .spe span:contains("Genre") a').each((_, a) => {
    const t = text(a, $); if (t) genres.push(t);
  });

  const episodes = [];
  $('.eplister ul li, .episodelist ul li, #daftarepisode li').each((_, li) => {
    const a = $(li).find('a').first();
    const href = absUrl(attr(a, 'href', $), BASE);
    if (!href) return;
    const epTitle = text($(li).find('.epl-title, .lchx, a').first(), $);
    const date = text($(li).find('.epl-date, .date, .zeebr').first(), $);
    episodes.push({
      title: epTitle || null,
      url: href,
      episode_number: parseEpisodeNumber(epTitle),
      date: date || null
    });
  });

  const altName = info['alternatif'] || info['alternative'] || info['judul alternatif'] || null;
  return {
    title: title || null,
    japanese_title: info['japanese'] || null,
    alternative_title: altName,
    poster,
    synopsis,
    genres: uniqueBy(genres, g => g.toLowerCase()),
    status: info['status'] || null,
    studio: info['studio'] || null,
    season: info['season'] || info['musim'] || null,
    rating: info['rating'] || info['skor'] || null,
    type: info['type'] || info['tipe'] || null,
    total_episodes: info['episodes'] || info['total episode'] || null,
    duration: info['duration'] || info['durasi'] || null,
    released: info['released'] || info['tanggal rilis'] || null,
    url: animeUrl,
    episodes: uniqueBy(episodes.filter(e => e.url), e => e.url)
  };
}

export async function getEpisodeDetail(episodeUrl) {
  const html = await fetchText(episodeUrl);
  const $ = loadHtml(html);
  const title = text($('.entry-title, h1.entry-title').first(), $) || text($('h1').first(), $);
  const animeLink = $('.naveps .nvs.nvsc a, .allc a, .animeinfo a[href*="/anime/"]').first();
  const anime = {
    title: text(animeLink, $) || null,
    url: absUrl(attr(animeLink, 'href', $), BASE)
  };

  const streams = [];
  // Pattern: select.mirror option contains base64 iframe
  $('select.mirror option').each((_, opt) => {
    const val = attr(opt, 'value', $);
    const label = text(opt, $);
    if (!val || val === '#' || /pilih/i.test(label || '')) return;
    let embedUrl = null;
    try {
      const decoded = Buffer.from(val, 'base64').toString('utf8');
      const m = decoded.match(/src="([^"]+)"/i) || decoded.match(/src='([^']+)'/i);
      if (m) embedUrl = m[1];
    } catch {
      // ignore
    }
    if (embedUrl) {
      streams.push({
        server: label || null,
        quality: extractQuality(label) || null,
        url: embedUrl,
        format: inferFormatFromUrl(embedUrl) || 'embed',
        requires_resolve: false,
        note: 'Public embed URL extracted from page metadata; availability depends on upstream host.'
      });
    }
  });

  // fallback: any iframe in embed holder
  const defaultIframe = attr($('#pembed iframe, .player-embed iframe, .embedholder iframe').first(), 'src', $);
  if (defaultIframe && !streams.some(s => s.url === defaultIframe)) {
    streams.unshift({ server: 'Default', quality: null, url: defaultIframe, format: inferFormatFromUrl(defaultIframe) || 'embed', requires_resolve: false, note: 'Default embed on page.' });
  }

  const downloads = [];
  $('.download ul li, .dlbox ul li, .batchlink ul li').each((_, li) => {
    const quality = text($(li).find('strong, b').first(), $);
    $(li).find('a').each((__, a) => {
      const href = absUrl(attr(a, 'href', $), BASE);
      const host = text(a, $);
      if (href && href.startsWith('http')) downloads.push({ quality: extractQuality(quality) || quality, host, url: href });
    });
  });

  let prevUrl = null, nextUrl = null;
  $('.naveps .nvs a').each((_, a) => {
    const cls = ($(a).attr('class') || '').toLowerCase();
    const href = absUrl(attr(a, 'href', $), BASE);
    const t = (text(a, $) || '').toLowerCase();
    if (cls.includes('prev') || t.includes('prev') || t.includes('sebelum')) prevUrl = href;
    if (cls.includes('next') || t.includes('next') || t.includes('selanjutnya')) nextUrl = href;
  });

  return {
    title,
    episode_number: parseEpisodeNumber(title),
    anime,
    url: episodeUrl,
    default_stream: defaultIframe ? { url: defaultIframe, format: inferFormatFromUrl(defaultIframe) || 'embed' } : null,
    streams: uniqueBy(streams.filter(s => s.url), s => `${s.server}|${s.url}`),
    downloads: uniqueBy(downloads.filter(d => d.url), d => `${d.quality}|${d.host}|${d.url}`),
    navigation: { previous: prevUrl, next: nextUrl }
  };
}

export async function getLatest() { return getHome().then(h => h.latest); }
export async function getPopular() {
  // no explicit popular page observed; use homepage latest
  const home = await getHome();
  return { items: home.latest, note: 'Animasu has no dedicated public popular endpoint; returning latest homepage items.' };
}
