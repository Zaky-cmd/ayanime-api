
# Anime Scraper API Engine

Node.js REST API that scrapes public anime information from multiple Indonesian anime websites and exposes a unified JSON API.

> **Important**: This project only reads publicly accessible pages. It does **not** bypass DRM, CAPTCHA, paywalls, authentication, or other access protections. It does **not** download or redistribute copyrighted video files. Streaming endpoints only return publicly exposed embed/stream URLs when they are present on the source page.

## Sources

| ID | Site | Method | Notes |
|---|---|---|---|
| `otakudesu` | https://otakudesu.show/ | HTML parsing (Cheerio) | WordPress-style pages |
| `kuronime` | https://kuronime.sbs/ | Inertia page-data parsing (JSON embedded in HTML) | `robots.txt` disallows `/api/`; scraper uses public pages only |
| `animasu` | https://v21.animasu.dog/ | HTML parsing (Cheerio) | WordPress/Animestream-style pages |

Each source has its own scraper module in `src/scrapers/`.

## Tech Stack

- Node.js (ES Modules)
- Express.js
- Axios
- Cheerio
- CORS
- Native Node test runner (`node --test`)

No database, no TypeScript, no Docker.

## Project Structure

```text
anime-scraper-api-engine/
├── src/
│   ├── config/
│   │   └── sources.js          # Source registry/config
│   ├── routes/
│   │   └── anime.js            # API routes
│   ├── scrapers/
│   │   ├── otakudesu.js        # Otakudesu scraper
│   │   ├── kuronime.js         # Kuronime scraper
│   │   └── animasu.js          # Animasu scraper
│   ├── services/
│   │   ├── animeService.js     # Orchestration + cache + multi-source
│   │   ├── cacheService.js     # In-memory TTL cache
│   │   ├── discoveryService.js  # Public API/endpoint discovery checks
│   │   └── sourceService.js    # Source registry + health checks
│   ├── utils/
│   │   ├── http.js             # Axios client, timeout, retry
│   │   ├── parser.js           # Cheerio/helpers/normalizers
│   │   └── response.js         # Unified JSON response helpers
│   └── server.js               # Express app entry
├── tests/
│   └── test-sources.js         # Live smoke tests
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Installation

```bash
npm install
```

## Run

```bash
npm start
```

Development (Node watch mode):

```bash
npm run dev
```

Server default: `http://localhost:3000`

Environment variables (see `.env.example`):

- `PORT` (default `3000`)
- `REQUEST_TIMEOUT_MS` (default `15000`)
- `CACHE_TTL_MS` (default `300000`)
- `MAX_CONCURRENCY` (reserved for future tuning)
- `USER_AGENT`

## API Endpoints

### General
- `GET /` — API info & endpoint index
- `GET /api/anime/sources` — list configured sources
- `GET /api/status` — per-source health check (response time / ok / error)
- `GET /api/anime/status` — same status endpoint (alias)

### Multi-source (aggregated)
- `GET /api/anime/home` — homepage sections from all sources
- `GET /api/anime/latest` — latest items from all sources
- `GET /api/anime/ongoing?page=1`
- `GET /api/anime/completed?page=1`
- `GET /api/anime/popular`
- `GET /api/anime/search?q=naruto&page=1`

### Per-source
- `GET /api/anime/:source/home` — scrape source homepage
- `GET /api/anime/:source/latest`
- `GET /api/anime/:source/ongoing?page=1`
- `GET /api/anime/:source/completed?page=1`
- `GET /api/anime/:source/popular`
- `GET /api/anime/:source/search?q=naruto&page=1`
- `GET /api/anime/:source/detail?url=...`
- `GET /api/anime/:source/episode?url=...`

Optional query for Otakudesu episode endpoint:
- `resolve=true` — best-effort resolve mirror payloads into embed URLs using the source page's public AJAX flow (may fail if source changes/protects requests).

### Convenience
- `GET /api/anime/detail?source=otakudesu&url=...`
- `GET /api/anime/episode?source=otakudesu&url=...`

`source` values: `otakudesu`, `kuronime`, `animasu`.

> Note: `url` must be a valid `http/https` URL from the corresponding source (typically taken from search/list/detail results).

## Response Format

All endpoints return JSON with a consistent envelope.

### List response (per source)
```json
{
  "success": true,
  "source": "otakudesu",
  "data": [
    {
      "title": "Anime Title",
      "poster": "https://...",
      "url": "https://...",
      "episode": "Episode 12",
      "status": "Ongoing"
    }
  ],
  "meta": { "cached": false }
}
```

### Detail response
```json
{
  "success": true,
  "source": "otakudesu",
  "data": {
    "title": "Anime Title",
    "poster": "https://...",
    "synopsis": "...",
    "genres": [],
    "status": "Ongoing",
    "episodes": []
  }
}
```

### Episode/stream response
```json
{
  "success": true,
  "source": "otakudesu",
  "data": {
    "title": "Anime Episode 1",
    "episode_number": 1,
    "anime": { "title": "Anime Title", "url": "https://..." },
    "url": "https://...",
    "default_stream": { "url": "https://...", "format": "embed" },
    "streams": [
      {
        "server": "Server 1",
        "quality": "720p",
        "url": "https://...",
        "format": "embed",
        "requires_resolve": true,
        "note": "Public embed URL extracted from page metadata; availability depends on upstream host."
      }
    ],
    "downloads": [],
    "navigation": { "previous": null, "next": null }
  }
}
```

### Multi-source response
```json
{
  "success": true,
  "source": "all",
  "data": [
    { "source": "otakudesu", "items": [] },
    { "source": "kuronime", "items": [] },
    { "source": "animasu", "items": [] }
  ],
  "meta": { "errors": [] }
}
```

## Example Requests

```bash
# info & health
curl "http://localhost:3000/"
curl "http://localhost:3000/api/anime/sources"
curl "http://localhost:3000/api/status"

# homepage (semua source / per source)
curl "http://localhost:3000/api/anime/home"
curl "http://localhost:3000/api/anime/otakudesu/home"
curl "http://localhost:3000/api/anime/kuronime/home"
curl "http://localhost:3000/api/anime/animasu/home"

# list & search
curl "http://localhost:3000/api/anime/otakudesu/ongoing?page=1"
curl "http://localhost:3000/api/anime/kuronime/completed?page=1"
curl "http://localhost:3000/api/anime/animasu/search?q=naruto&page=1"
curl "http://localhost:3000/api/anime/search?q=naruto"

# detail & episode (pakai URL dari hasil search/list/detail)
curl "http://localhost:3000/api/anime/otakudesu/detail?url=https://otakudesu.show/anime/borot-sub-indo/"
curl "http://localhost:3000/api/anime/otakudesu/episode?url=https://otakudesu.show/episode/btr-ng-episode-293-sub-indo/"
curl "http://localhost:3000/api/anime/otakudesu/episode?resolve=true&url=https://otakudesu.show/episode/btr-ng-episode-293-sub-indo/"
curl "http://localhost:3000/api/anime/detail?source=animasu&url=https://v21.animasu.dog/anime/boruto-naruto-next-generations-subtitle-indo/"
```

## Streaming / Episode Notes

- **Otakudesu**: episode pages expose mirror options as base64-encoded embed snippets (`data-content`). The scraper decodes them to extract the public embed URL.
- **Animasu**: episode pages expose mirror options in a `<select class="mirror">` with base64-encoded iframe values. The scraper decodes them.
- **Kuronime**: episode pages are Inertia-rendered; the scraper extracts page props. If the source does not expose public stream server URLs in page props/HTML, the API returns an empty `streams` array (no fake URLs).

The API never fabricates stream URLs.

## API Discovery

`src/services/discoveryService.js` performs safe checks (e.g. `robots.txt`, sitemap, `wp-json` when relevant) and records findings. It is used to decide whether a public JSON endpoint exists before relying on HTML parsing.

## Error Handling & Resilience

- Request timeout + limited retries for transient errors
- In-memory TTL cache
- Per-source error isolation in aggregated endpoints (one source failing does not fail others)
- JSON error responses

## Adding a New Source

1. Create `src/scrapers/<source>.js` exporting: `getLatest/getHome`, `getOngoing`, `getCompleted` (if available), `getPopular` (if available), `search`, `getAnimeDetail`, `getEpisodeDetail`.
2. Register the source in `src/config/sources.js`.
3. Add it to `src/services/sourceService.js` scraper map.
4. Add tests in `tests/test-sources.js`.

## Testing

Live smoke tests (real network requests):

```bash
npm test
```

Or:

```bash
node --test
```

Tests may fail if a target site is unavailable, blocked, or changed its markup. The tests do not generate fake data.

## Legal / Usage

- Respect each site's terms, robots rules, and rate limits.
- Use for personal/educational integration experiments.
- Do not use this project to bypass protections or redistribute copyrighted media.

# ayanime-api
>>>>>>> 12b5d6837ec71a2c883d9a480e96f0502c8fb1a9
