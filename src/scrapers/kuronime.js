import { fetchText } from '../utils/http.js';
import { loadHtml, parseEpisodeNumber, uniqueBy, cleanSynopsis } from '../utils/parser.js';
import { SOURCES } from '../config/sources.js';

const BASE = SOURCES.kuronime.baseUrl;
const SOURCE = 'kuronime';

function extractInertia(html) {
  // Kuronime embeds Inertia page data in a script tag: <script data-page="app" type="application/json">...</script>
  const m = html.match(/<script[^>]*data-page="app"[^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

function mapAnimeCard(a) {
  if (!a) return null;
  const url = a.href ? new URL(a.href, BASE).toString() : (a.slug ? `${BASE}/anime/${a.slug}` : null);
  const ep = a.episodes || {};
  return {
    title: a.title || null,
    poster: a.poster || null,
    url,
    slug: a.slug || null,
    type: a.type || null,
    year: a.year ?? null,
    episode: ep.released != null ? `Episode ${ep.released}` : null,
    episode_number: ep.released ?? null,
    total_episodes: ep.total ?? null,
    score: a.score ?? null,
    status: a.isOngoing ? 'Ongoing' : (a.isOngoing === false ? 'Completed' : null)
  };
}

function mapScheduleEntry(item) {
  if (!item) return null;
  const anime = item.anime || {};
  return {
    title: anime.title || item.title || null,
    url: anime.href ? new URL(anime.href, BASE).toString() : (anime.slug ? `${BASE}/anime/${anime.slug}` : null),
    poster: anime.poster || null,
    episode: item.episode != null ? `Episode ${item.episode}` : (anime.episodes?.released != null ? `Episode ${anime.episodes.released}` : null),
    episode_number: item.episode ?? anime.episodes?.released ?? null,
    time: item.time || null,
    day: item.day || null
  };
}

async function fetchPageProps(path) {
  const html = await fetchText(new URL(path, BASE).toString());
  const page = extractInertia(html);
  if (!page) {
    // Fallback: try Inertia JSON request header (some setups support it)
    // but we avoid /api/ per robots; X-Inertia is a header on same page URL.
    throw new Error('Kuronime: unable to parse embedded page data. Page structure may have changed or is protected.');
  }
  return { page, props: page.props || {}, html };
}

export async function getHome() {
  const { props } = await fetchPageProps('/');
  const latest = props.latest || {};
  const all = (latest.all || []).map(mapAnimeCard).filter(Boolean);
  const ongoing = (latest.all || []).filter(x => x?.isOngoing).map(mapAnimeCard).filter(Boolean);
  const completed = (latest.all || []).filter(x => x && x.isOngoing === false).map(mapAnimeCard).filter(Boolean);
  return {
    latest: uniqueBy(all, x => x.url),
    ongoing: uniqueBy(ongoing, x => x.url),
    completed: uniqueBy(completed, x => x.url),
    schedule: (props.schedule || []).map(day => ({
      date: day.date || null,
      entries: (day.entries || []).map(mapScheduleEntry).filter(Boolean)
    })),
    popular: uniqueBy((props.rankings?.week || props.rankings?.day || []).map(mapAnimeCard).filter(Boolean), x => x.url)
  };
}

export async function getLatest() {
  const home = await getHome();
  return home.latest;
}

export async function getOngoing(page = 1) {
  const path = page > 1 ? `/ongoing-anime?page=${page}` : '/ongoing-anime';
  const { props } = await fetchPageProps(path);
  const items = (props.anime || []).map(mapAnimeCard).filter(Boolean);
  const pagination = props.pagination || {};
  return {
    items: uniqueBy(items, x => x.url),
    page: pagination.page || page,
    has_next_page: (pagination.page || page) < (pagination.lastPage || 1),
    next_page: (pagination.page || page) < (pagination.lastPage || 1) ? (pagination.page || page) + 1 : null,
    total: pagination.total ?? null,
    last_page: pagination.lastPage ?? null
  };
}

export async function getCompleted(page = 1) {
  // Kuronime archive can be filtered by status=completed
  const path = page > 1 ? `/anime?status=completed&page=${page}` : '/anime?status=completed';
  const { props } = await fetchPageProps(path);
  const items = (props.anime || []).map(mapAnimeCard).filter(Boolean);
  const pagination = props.pagination || {};
  return {
    items: uniqueBy(items, x => x.url),
    page: pagination.page || page,
    has_next_page: (pagination.page || page) < (pagination.lastPage || 1),
    next_page: (pagination.page || page) < (pagination.lastPage || 1) ? (pagination.page || page) + 1 : null,
    total: pagination.total ?? null,
    last_page: pagination.lastPage ?? null
  };
}

export async function getPopular() {
  const { props } = await fetchPageProps('/popular-anime');
  const items = (props.anime || []).map(mapAnimeCard).filter(Boolean);
  const pagination = props.pagination || {};
  return {
    items: uniqueBy(items, x => x.url),
    page: pagination.page || 1,
    has_next_page: (pagination.page || 1) < (pagination.lastPage || 1),
    next_page: (pagination.page || 1) < (pagination.lastPage || 1) ? (pagination.page || 1) + 1 : null,
    total: pagination.total ?? null,
    last_page: pagination.lastPage ?? null
  };
}

export async function search(query, page = 1) {
  // Confirmed param name is 'q'
  const params = new URLSearchParams();
  params.set('q', query);
  if (page > 1) params.set('page', String(page));
  const { props } = await fetchPageProps(`/anime?${params.toString()}`);
  const items = (props.anime || []).map(mapAnimeCard).filter(Boolean);
  const pagination = props.pagination || {};
  return {
    items: uniqueBy(items, x => x.url),
    page: pagination.page || page,
    has_next_page: (pagination.page || page) < (pagination.lastPage || 1),
    next_page: (pagination.page || page) < (pagination.lastPage || 1) ? (pagination.page || page) + 1 : null,
    total: pagination.total ?? null,
    last_page: pagination.lastPage ?? null,
    query
  };
}

export async function getAnimeDetail(animeUrl) {
  const { props } = await fetchPageProps(new URL(animeUrl).pathname);
  const anime = props.anime || props.detail || props.show || null;
  const source = anime || props;

  // On Kuronime detail page: props.episodes is the episode list (array),
  // while source.episodes is metadata like {released,total}.
  const rawEpisodes = Array.isArray(props.episodes)
    ? props.episodes
    : (Array.isArray(source.episodes) ? source.episodes : []);

  const episodes = rawEpisodes.map(ep => {
    const href = ep.href || ep.url || null;
    return {
      title: ep.title || (ep.number != null ? `Episode ${ep.number}` : null),
      url: href ? new URL(href, BASE).toString() : null,
      episode_number: ep.number ?? parseEpisodeNumber(ep.title),
      date: ep.released_at || ep.date || null,
      filler: ep.filler ?? null
    };
  }).filter(e => e.url);

  const metaEpisodes = (!Array.isArray(source.episodes) && source.episodes) ? source.episodes : (props.anime?.episodes || null);

  return {
    title: source.title || null,
    japanese_title: source.japanese || source.title_japanese || source.japanese_title || null,
    alternative_title: source.synonyms || source.title_synonyms || source.alternative_title || null,
    poster: source.poster || source.image || null,
    synopsis: cleanSynopsis(source.synopsis || source.description || null),
    genres: (source.genres || []).map(g => typeof g === 'string' ? g : (g.name || g.title)).filter(Boolean),
    status: source.status || (metaEpisodes?.isOngoing ? 'Ongoing' : null),
    studio: (source.studios || []).map(s => typeof s === 'string' ? s : (s.name || s.title)).filter(Boolean).join(', ') || null,
    season: source.premiered || source.season || (source.season_name ? `${source.season_name} ${source.season_year || ''}`.trim() : null),
    rating: source.score ?? source.rating ?? null,
    type: source.type || null,
    total_episodes: metaEpisodes?.total ?? source.total_episodes ?? null,
    released_episodes: metaEpisodes?.released ?? null,
    duration: source.duration || null,
    aired: source.aired || null,
    url: animeUrl,
    episodes
  };
}

export async function getEpisodeDetail(episodeUrl) {
  const { props, html } = await fetchPageProps(new URL(episodeUrl).pathname);
  const ep = props.episode || props;
  const anime = ep.anime || props.anime || {};

  const streams = [];
  // Kuronime may expose servers/mirrors in props
  const serverSources = ep.servers || ep.mirrors || ep.streams || props.servers || props.mirrors || [];
  for (const s of serverSources) {
    if (!s) continue;
    const url = s.url || s.embed || s.link || s.src || null;
    if (!url) continue;
    streams.push({
      server: s.name || s.server || s.label || null,
      quality: s.quality || s.resolution || null,
      url,
      format: s.format || (String(url).includes('.m3u8') ? 'hls' : String(url).includes('.mp4') ? 'mp4' : 'embed'),
      requires_resolve: false,
      note: 'Public stream URL exposed by source page metadata.'
    });
  }

  // Also try to parse any obvious embed/iframe from HTML as fallback
  if (streams.length === 0) {
    const $ = loadHtml(html);
    $('iframe[src]').each((_, el) => {
      const src = $(el).attr('src');
      if (src && src.startsWith('http')) {
        streams.push({ server: 'Embed', quality: null, url: src, format: src.includes('.m3u8') ? 'hls' : 'embed', requires_resolve: false, note: 'Embed found in page HTML.' });
      }
    });
  }

  const downloads = (ep.downloads || props.downloads || []).map(d => ({
    quality: d.quality || null,
    host: d.host || d.server || d.name || null,
    url: d.url || d.link || null
  })).filter(d => d.url);

  return {
    title: ep.title || (ep.number != null ? `Episode ${ep.number}` : null),
    episode_number: ep.number ?? parseEpisodeNumber(ep.title),
    anime: {
      title: anime.title || null,
      url: anime.href ? new URL(anime.href, BASE).toString() : (anime.slug ? `${BASE}/anime/${anime.slug}` : null)
    },
    url: episodeUrl,
    default_stream: streams[0] ? { url: streams[0].url, format: streams[0].format } : null,
    streams: uniqueBy(streams.filter(s => s.url), s => `${s.server}|${s.url}`),
    downloads: uniqueBy(downloads, d => `${d.quality}|${d.host}|${d.url}`),
    navigation: {
      previous: ep.prev?.href ? new URL(ep.prev.href, BASE).toString() : (ep.prev_url || null),
      next: ep.next?.href ? new URL(ep.next.href, BASE).toString() : (ep.next_url || null)
    }
  };
}
