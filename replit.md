# ENAWII TELEVISION

## Overview

ENAWII TELEVISION is a full-stack IPTV streaming web application that lets users browse and watch live TV channels directly in the browser — no login required.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **Frontend**: React + Vite + Tailwind CSS v4 (dark cinematic theme)
- **Backend**: Express 5 API server
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Video player**: hls.js for HLS stream playback
- **Transcoding**: FFmpeg (H.264/AAC output, for H.265/4K channels)
- **Build**: esbuild (CJS bundle)

## Features

- Browse **10,800+ live IPTV channels** from two sources, merged and deduplicated
- HLS video streaming directly in the browser (hls.js)
- Real-time FFmpeg transcoding for H.265 / 4K channels — auto-fallback
- Favorites system (heart button, persisted in localStorage)
- Recently watched channels (last 20, shown on home page)
- Channel navigation (up/down in watch page, keyboard ↑ ↓)
- Keyboard shortcuts: Space=play, M=mute, F=fullscreen, ↑↓=next/prev channel
- .srt subtitle file upload support
- Program guide (EPG) per channel
- Mobile fullscreen: full iOS Safari support via `webkitEnterFullscreen`
- Smart TV / Google TV mode (D-pad navigation, large focus rings, auto-detect)
- Render.com deployment ready (see `renderme` file at project root)
- No login/registration required
- Fully responsive, dark TV-themed UI

## IPTV Sources

- **Source 1** (Main): `http://g-tv.cx:1991` — 3,739 channels
- **Source 2** (Extra): `http://zngma.com:80` — 7,075 unique channels after dedup
- **Total**: 10,814 channels across 249 categories
- Sources merged via `artifacts/api-server/src/lib/sources.ts`
- Virtual ID scheme: `sourceId × 1_000_000 + realId`
  - Source 1 → IDs 1,000,001 – 1,999,999
  - Source 2 → IDs 2,000,001 – 2,999,999

## Key Files

```
artifacts/api-server/src/
  lib/sources.ts          — multi-source merge engine (main file)
  lib/xtream.ts           — Xtream types + EPG
  routes/iptv.ts          — IPTV API routes (uses sources.ts)
  routes/transcode.ts     — FFmpeg HLS transcoding
  routes/hls-proxy.ts     — HLS stream proxy (HTTP→HTTPS)
  app.ts                  — Express app + production static serving

artifacts/enawii-tv/src/
  lib/tv-mode.ts          — Smart TV detection + D-pad nav
  components/hls-player.tsx — Video player (HLS + transcoding + iOS fullscreen)
  pages/home.tsx          — Channel grid / category browser
  pages/watch.tsx         — Watch page with sidebar

renderme                  — Render.com deployment guide + env vars
```

## Environment Variables

| Variable | Description |
|---|---|
| `PORT` | Server port (required, set by Render automatically) |
| `XTREAM1_HOST` | Source 1 host URL |
| `XTREAM1_USERNAME` | Source 1 username |
| `XTREAM1_PASSWORD` | Source 1 password |
| `XTREAM2_HOST` | Source 2 host URL |
| `XTREAM2_USERNAME` | Source 2 username |
| `XTREAM2_PASSWORD` | Source 2 password |

## Smart TV Support

Yes — Sony TV / Google TV runs Chrome, so the web app works natively.

- Open app URL in the TV browser, or add `?tv=1` to force TV Mode
- D-pad (arrow keys) navigates between all focusable elements
- Blue focus ring shows current selection
- Larger font and button sizes in TV mode
- Auto-detected from screen size or user-agent
- Toggle button always visible (bottom-right corner)

## Render.com Deployment

See the `renderme` file at the project root for full step-by-step instructions.
The API server serves the built React frontend in production (`NODE_ENV=production`).
