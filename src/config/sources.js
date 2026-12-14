export const SOURCES = {
  otakudesu: {
    id: 'otakudesu',
    name: 'Otakudesu',
    baseUrl: 'https://otakudesu.show',
    enabled: true,
    type: 'html',
    notes: 'WordPress/Animestream-style HTML. Public pages only.'
  },
  kuronime: {
    id: 'kuronime',
    name: 'Kuronime',
    baseUrl: 'https://kuronime.sbs',
    enabled: true,
    type: 'html',
    notes: 'Inertia.js app. robots.txt disallows /api/. Scraper only uses publicly allowed pages and may be limited by site protections.'
  },
  animasu: {
    id: 'animasu',
    name: 'Animasu',
    baseUrl: 'https://v21.animasu.dog',
    enabled: true,
    type: 'html',
    notes: 'WordPress/Animestream-style HTML. Public pages only.'
  }
};

export const SOURCE_IDS = Object.keys(SOURCES);

export function getSourceConfig(id) {
  return SOURCES[id] || null;
}
