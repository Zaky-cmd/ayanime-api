import { fetchText, postForm } from '../utils/http.js';
import { loadHtml, text, attr, absUrl, cleanSynopsis, parseEpisodeNumber, uniqueBy, extractQuality, inferFormatFromUrl } from '../utils/parser.js';
import { SOURCES } from '../config/sources.js';

const BASE = SOURCES.otakudesu.baseUrl;
const SOURCE = 'otakudesu';

function normalizeAnimeCard($, el, extra = {}) {
  const a = $(el).find('a').first();
  const href = absUrl(attr(a, 'href', $), BASE);
  const title = text($(el).find('h2, .jdlflm, .tt').first(), $) || text(a, $);
  const poster = absUrl(attr($(el).find('img').first(), 'src', $), BASE);
  const episodeText = text($(el).find('.epz').first(), $);
  const day = text($(el).find('.epztipe').first(), $);
  const releaseDate = text($(el).find('.newnime').first(), $);
  return {
    title: title || null,
    poster: poster || null,
    url: href || null,
    episode: episodeText || null,
    episode_number: parseEpisodeNumber(episodeText),
    day: day || null,
    release_date: releaseDate || null,
    status: extra.status ?? null
  };
}

export async function getHome() {
  const html = await fetchText(BASE + '/');
  const $ = loadHtml(html);
  const sections = [];
  $('.rseries, .venz').each((_, block) => {
    // handled below
  });

  const ongoing = [];
  $('.venz').first().find('ul > li').each((_, li) => {
    ongoing.push(normalizeAnimeCard($, li, { status: 'Ongoing' }));
  });
  // completed section is the second .venz
  const completed = [];
  const venzBlocks = $('.venz');
  if (venzBlocks.length > 1) {
    $(venzBlocks[1]).find('ul > li').each((_, li) => {
      completed.push(normalizeAnimeCard($, li, { status: 'Completed' }));
    });
  }

  return { ongoing: uniqueBy(ongoing.filter(x => x.url), x => x.url), completed: uniqueBy(completed.filter(x => x.url), x => x.url) };
}

export async function getOngoing(page = 1) {
  const url = page > 1 ? `${BASE}/ongoing-anime/page/${page}/` : `${BASE}/ongoing-anime/`;
  const html = await fetchText(url);
  const $ = loadHtml(html);
  const items = [];
  $('.venz ul > li').each((_, li) => items.push(normalizeAnimeCard($, li, { status: 'Ongoing' })));
  const next = $('.pagination .next, .pagenavix .next, a.next').first();
  return { items: uniqueBy(items.filter(x => x.url), x => x.url), page, has_next_page: next.length > 0, next_page: next.length > 0 ? page + 1 : null };
}

export async function getCompleted(page = 1) {
  const url = page > 1 ? `${BASE}/complete-anime/page/${page}/` : `${BASE}/complete-anime/`;
  const html = await fetchText(url);
  const $ = loadHtml(html);
  const items = [];
  $('.venz ul > li').each((_, li) => items.push(normalizeAnimeCard($, li, { status: 'Completed' })));
  const next = $('.pagination .next, .pagenavix .next, a.next').first();
  return { items: uniqueBy(items.filter(x => x.url), x => x.url), page, has_next_page: next.length > 0, next_page: next.length > 0 ? page + 1 : null };
}

export async function search(query, page = 1) {
  const url = new URL(BASE + '/');
  url.searchParams.set('s', query);
  url.searchParams.set('post_type', 'anime');
  // Otakudesu search doesn't use normal /page/n with ?s the same way reliably; try common pattern
  const fetchUrl = page > 1 ? `${BASE}/page/${page}/?s=${encodeURIComponent(query)}&post_type=anime` : url.toString();
  const html = await fetchText(fetchUrl);
  const $ = loadHtml(html);
  const items = [];
  // Search results can be in .chivsrc li or .venutama ul li
  $('.chivsrc li, .page .venutama ul > li, .venser .venutama ul > li').each((_, li) => {
    const a = $(li).find('h2 a, a').first();
    const href = absUrl(attr(a, 'href', $), BASE);
    if (!href || !href.includes('/anime/')) return;
    const title = text($(li).find('h2').first(), $) || text(a, $);
    const poster = absUrl(attr($(li).find('img').first(), 'src', $), BASE);
    const genres = [];
    $(li).find('.set a').each((__, g) => { const t = text(g, $); if (t) genres.push(t); });
    const status = text($(li).find('.set:contains("Status")').first(), $)?.replace(/^Status\s*:\s*/i, '') || null;
    items.push({
      title: title || null,
      poster: poster || null,
      url: href,
      genres,
      status,
      episode: null,
      episode_number: null
    });
  });
  // fallback: some themes use different markup
  if (items.length === 0) {
    $('ul.chivsrc li').each((_, li) => {
      const a = $(li).find('h2 a').first();
      const href = absUrl(attr(a, 'href', $), BASE);
      if (!href) return;
      items.push({
        title: text(a, $),
        poster: absUrl(attr($(li).find('img').first(), 'src', $), BASE),
        url: href,
        genres: $(li).find('.set a').map((__, g) => text(g, $)).get().filter(Boolean),
        status: null,
        episode: null,
        episode_number: null
      });
    });
  }
  const next = $('.pagination .next, .pagenavix .next, a.next, .hpage .r').first();
  const clean = uniqueBy(items.filter(x => x.url), x => x.url);
  return { items: clean, page, has_next_page: next.length > 0, next_page: next.length > 0 ? page + 1 : null, query };
}

export async function getAnimeDetail(animeUrl) {
  const html = await fetchText(animeUrl);
  const $ = loadHtml(html);
  const info = {};
  $('.infozingle p, .infozin p, .infosingle p').each((_, p) => {
    const raw = $(p).text().replace(/\s+/g, ' ').trim();
    const m = raw.match(/^([^:]+):\s*(.*)$/);
    if (m) info[m[1].trim().toLowerCase()] = m[2].trim();
  });
  const title = text($('.jdlrx h1, .infozingle p:contains("Judul")').first(), $)?.replace(/^Judul\s*:\s*/i, '')
    || text($('.subheading h1').first(), $)
    || null;
  const poster = absUrl(attr($('.fotoanime img').first(), 'src', $), BASE);
  const synopsis = cleanSynopsis(text($('.sinopc p').first(), $) || $('.sinopc').text().replace(/\s+/g, ' ').trim());
  const genres = [];
  $('.infozingle p:contains("Genre") a, .infozin p:contains("Genre") a').each((_, a) => { const t = text(a, $); if (t) genres.push(t); });
  const episodes = [];
  const batches = [];
  $('.episodelist ul li').each((_, li) => {
    const a = $(li).find('a').first();
    const href = absUrl(attr(a, 'href', $), BASE);
    const epTitle = text(a, $);
    const epDate = text($(li).find('.zeebr').first(), $);
    if (!href) return;
    const item = { title: epTitle, url: href, episode_number: parseEpisodeNumber(epTitle), date: epDate || null };
    if (href.includes('/episode/')) episodes.push(item);
    else batches.push(item);
  });

  return {
    title: info['judul'] || title,
    japanese_title: info['japanese'] || null,
    alternative_title: info['japanese'] || null,
    poster,
    synopsis,
    genres,
    status: info['status'] || null,
    studio: info['studio'] || null,
    season: info['musim'] || null,
    rating: info['skor'] || null,
    type: info['tipe'] || null,
    total_episodes: info['total episode'] || null,
    duration: info['durasi'] || null,
    released: info['tanggal rilis'] || null,
    producer: info['produser'] || null,
    url: animeUrl,
    episodes,
    batches
  };
}

function decodeMirrorPayload(dataContent) {
  if (!dataContent) return { embedUrl: null, payload: null };
  try {
    const decoded = Buffer.from(dataContent, 'base64').toString('utf8');
    // Case 1: iframe HTML
    const m = decoded.match(/src=\"([^\"]+)\"/i) || decoded.match(/src='([^']+)'/i);
    if (m) return { embedUrl: m[1], payload: null };
    // Case 2: direct URL
    if (/^https?:/i.test(decoded.trim())) return { embedUrl: decoded.trim(), payload: null };
    // Case 3: JSON payload (id,i,q) used by Otakudesu AJAX resolver
    try {
      const payload = JSON.parse(decoded);
      if (payload && typeof payload === 'object') return { embedUrl: null, payload };
    } catch { /* not json */ }
  } catch { /* ignore */ }
  return { embedUrl: null, payload: null };
}

function extractAjaxActions(html) {
  // Minified page script contains two admin-ajax actions:
  // 1) action to fetch stream payload -> sets #pembed innerHTML
  // 2) action to fetch nonce -> sets window.__x__nonce
  const getM = html.match(/action:"([a-f0-9]{32})"\}\)\.done\(\(\{data:a\}\)=>\{document\.getElementById\("pembed"\)\.innerHTML=atob\(a\)\}\)/);
  const nonceM = html.match(/action:"([a-f0-9]{32})"\}\)/g);
  // Fallback: pick from known positions by looking around markers
  let nonceAction = nonceM ? null : null;
  let getAction = getM ? getM[1] : null;
  // nonce action appears near window.__x__nonce=a
  const nonceNear = html.match(/action:"([a-f0-9]{32})"\}\)\.done\(\(\{data:a\}\)=>\{window\.__x__nonce=a/);
  if (nonceNear) nonceAction = nonceNear[1];
  if (!getAction) {
    const getNear = html.match(/action:"([a-f0-9]{32})"\}\)\.done\(\(\{data:a\}\)=>\{document\.getElementById\("pembed"\)/);
    if (getNear) getAction = getNear[1];
  }
  // last resort: find all 32-hex actions in the ajax block
  if (!nonceAction || !getAction) {
    const blockIdx = html.indexOf('window.__x__nonce');
    if (blockIdx !== -1) {
      const block = html.slice(blockIdx, blockIdx + 1200);
      const acts = [...block.matchAll(/action:"([a-f0-9]{32})"/g)].map(m=>m[1]);
      // observed order: getAction first, nonceAction second
      if (!getAction && acts[0]) getAction = acts[0];
      if (!nonceAction && acts[1]) nonceAction = acts[1];
    }
  }
  return { nonceAction, getAction };
}

export async function resolveMirror(episodeUrl, payload) {
  // Best-effort: uses the same public AJAX endpoints referenced by the episode page.
  // This does not bypass CAPTCHA/DRM/auth; it only reproduces the page's own public request.
  const html = await fetchText(episodeUrl);
  const { nonceAction, getAction } = extractAjaxActions(html);
  if (!nonceAction || !getAction) {
    return { ok: false, error: 'Could not find public AJAX actions on episode page' };
  }
  try {
    const nonceRespRaw = await postForm(`${BASE}/wp-admin/admin-ajax.php`, { action: nonceAction }, {
      headers: { Referer: episodeUrl, 'X-Requested-With': 'XMLHttpRequest', Origin: BASE }
    });
    let nonce;
    try { nonce = JSON.parse(nonceRespRaw)?.data; } catch { nonce = null; }
    if (!nonce) return { ok: false, error: 'Failed to obtain nonce', raw: String(nonceRespRaw).slice(0, 200) };

    const respRaw = await postForm(`${BASE}/wp-admin/admin-ajax.php`, {
      ...payload,
      nonce,
      action: getAction
    }, {
      headers: { Referer: episodeUrl, 'X-Requested-With': 'XMLHttpRequest', Origin: BASE }
    });
    let decoded = null;
    try {
      const parsed = JSON.parse(respRaw);
      if (parsed?.data) decoded = Buffer.from(parsed.data, 'base64').toString('utf8');
    } catch {
      // sometimes response may be raw
      decoded = respRaw;
    }
    const m = decoded?.match(/src=\"([^\"]+)\"/i) || decoded?.match(/src='([^']+)'/i);
    const url = m ? m[1] : (decoded && /^https?:/i.test(decoded.trim()) ? decoded.trim() : null);
    return { ok: !!url, url, format: url ? (url.includes('.m3u8') ? 'hls' : 'embed') : null, raw_html: url ? undefined : (decoded || '').slice(0, 300) };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

export async function getEpisodeDetail(episodeUrl, options = {}) {
  const html = await fetchText(episodeUrl);
  const $ = loadHtml(html);
  const title = text($('.venutama h1.posttl, h1.posttl').first(), $);
  const animeLink = $('.flir a[href*="/anime/"]').first();
  const anime = {
    title: text(animeLink, $) || null,
    url: absUrl(attr(animeLink, 'href', $), BASE)
  };

  const streams = [];
  $('.mirrorstream').each((_, block) => {
    const quality = text($(block).find('strong').first(), $) || null;
    $(block).find('ul li a').each((__, a) => {
      const serverName = text(a, $);
      const dataContent = attr(a, 'data-content', $);
      const href = attr(a, 'href', $);
      const { embedUrl: decodedUrl, payload } = decodeMirrorPayload(dataContent);
      let embedUrl = decodedUrl;
      if (!embedUrl && href && href.startsWith('http')) embedUrl = href;
      if (serverName || dataContent) {
        streams.push({
          server: serverName || null,
          quality: extractQuality(quality) || extractQuality(serverName) || quality || null,
          url: embedUrl,
          format: inferFormatFromUrl(embedUrl) || (embedUrl ? 'embed' : null),
          requires_resolve: !embedUrl && !!payload,
          mirror_payload: payload || null,
          note: embedUrl
            ? 'Public embed URL extracted from page metadata.'
            : 'Mirror payload found on page; public AJAX resolve is required by source site to obtain embed URL.'
        });
      }
    });
  });

  // Optional best-effort resolution (only when explicitly requested)
  if (options.resolve && streams.some(s => s.requires_resolve && s.mirror_payload)) {
    const { nonceAction, getAction } = extractAjaxActions(html);
    if (nonceAction && getAction) {
      try {
        const nonceRespRaw = await postForm(`${BASE}/wp-admin/admin-ajax.php`, { action: nonceAction }, {
          headers: { Referer: episodeUrl, 'X-Requested-With': 'XMLHttpRequest', Origin: BASE }
        });
        const nonce = JSON.parse(nonceRespRaw)?.data;
        if (nonce) {
          for (const s of streams) {
            if (!s.url && s.mirror_payload) {
              try {
                const respRaw = await postForm(`${BASE}/wp-admin/admin-ajax.php`, { ...s.mirror_payload, nonce, action: getAction }, {
                  headers: { Referer: episodeUrl, 'X-Requested-With': 'XMLHttpRequest', Origin: BASE }
                });
                const parsed = JSON.parse(respRaw);
                if (parsed?.data) {
                  const decoded = Buffer.from(parsed.data, 'base64').toString('utf8');
                  const m = decoded.match(/src=\"([^\"]+)\"/i) || decoded.match(/src='([^']+)'/i);
                  const url = m ? m[1] : (/^https?:/i.test(decoded.trim()) ? decoded.trim() : null);
                  if (url) {
                    s.url = url;
                    s.format = inferFormatFromUrl(url) || 'embed';
                    s.requires_resolve = false;
                    s.note = 'Resolved via public Otakudesu AJAX endpoint.';
                  }
                }
              } catch { /* keep unresolved */ }
            }
          }
        }
      } catch { /* ignore */ }
    }
  }

  // Pattern 2: download links (public URLs shown on page)
  const downloads = [];
  $('.download ul li').each((_, li) => {
    const quality = text($(li).find('strong').first(), $);
    $(li).find('a').each((__, a) => {
      const href = absUrl(attr(a, 'href', $), BASE);
      const host = text(a, $);
      if (href) downloads.push({ quality: extractQuality(quality) || quality, host, url: href });
    });
  });

  // Also capture default iframe if present
  const defaultIframe = attr($('#pembed iframe, .responsive-embed-stream iframe, #embed_holder iframe').first(), 'src', $);

  const prev = absUrl(attr($('.flir a:contains("Previous") , .prevnext .flir a[rel="prev"]').first(), 'href', $), BASE);
  // better prev/next detection
  let prevUrl = null; let nextUrl = null;
  $('.prevnext a').each((_, a) => {
    const t = (text(a, $) || '').toLowerCase();
    const href = absUrl(attr(a, 'href', $), BASE);
    if (t.includes('prev') || t.includes('sebelum')) prevUrl = href;
    if (t.includes('next') || t.includes('lanjut')) nextUrl = href;
  });

  // episode list for navigation
  const allEpisodes = [];
  $('#selectcog option').each((_, o) => {
    const href = attr(o, 'value', $);
    const label = text(o, $);
    if (href && href.startsWith('http')) allEpisodes.push({ title: label, url: href, episode_number: parseEpisodeNumber(label) });
  });

  const episodeNumber = parseEpisodeNumber(title);
  return {
    title,
    episode_number: episodeNumber,
    anime,
    url: episodeUrl,
    default_stream: defaultIframe ? { url: defaultIframe, format: inferFormatFromUrl(defaultIframe) || 'embed' } : null,
    streams: uniqueBy(streams.filter(s => s.url || s.server), s => `${s.quality}|${s.server}|${s.url}`),
    downloads: uniqueBy(downloads.filter(d => d.url), d => `${d.quality}|${d.host}|${d.url}`),
    navigation: { previous: prevUrl, next: nextUrl },
    available_episodes: allEpisodes
  };
}

export async function getLatest() { return getHome().then(h => h.ongoing); }
export async function getPopular() {
  // Otakudesu doesn't have a clear "popular" page; use ongoing as fallback and mark note
  const home = await getHome();
  return { items: home.ongoing, note: 'Otakudesu has no dedicated public popular endpoint; returning latest ongoing items.' };
}
