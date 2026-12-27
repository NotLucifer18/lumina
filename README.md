# ✨ Lumina

**Your photo already knows its song. Lumina finds it.**

Upload a photo → Lumina reads its mood, scene and colours → ranked songs + short, non-corny captions for your story/reel, in seconds.

Built for **HackSprint 3.0 · Open Innovation** by Morningstar.

## Run it

```bash
npm install
npm run dev   # http://localhost:3000
```

No keys needed: the demo works in mock mode (colour-signal heuristic + curated catalogue).

## How it works

1. **Photo upload** (`src/app/page.tsx`) — client extracts dominant colours, brightness, warmth and saturation on a canvas. No photo leaves the browser in mock mode.
2. **Analysis** (`src/lib/analyze.ts`) — signals → mood / scene / energy / vibe tags. Swap point for a multimodal vision model (`VISION_API_KEY`, see `.env.example`).
3. **Songs** (`src/lib/catalog.ts`, `src/lib/spotify.ts`) — curated catalogue ranked by mood + energy, filtered by language (English / Hindi / Tamil). If `SPOTIFY_CLIENT_ID` + `SPOTIFY_CLIENT_SECRET` are set, live Spotify search (Client Credentials, server-side) replaces it with real tracks, previews and links.
4. **Captions** — minimal / poetic / playful, one-tap copy.

API: `POST /api/analyze { signals, language }`, `GET /api/songs`.

## Roadmap (36h MVP → beyond)

- [x] Photo upload + vibe tags + top-5 songs + captions + language filter
- [ ] Vision-AI mood/scene detection
- [ ] Live Spotify previews (keys ready, see `.env.example`)
- [ ] Story-style preview card, save/history
- [ ] Video/reel audio, direct posting, taste profile, trip playlists

## Stack

Next.js + React + TypeScript + Tailwind CSS · Spotify API · vision AI (planned) · Vercel (planned)

Submission text: [`docs/SUBMISSION.md`](docs/SUBMISSION.md)
