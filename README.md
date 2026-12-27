# Lumina

Your photo already knows its song. Lumina finds it.

Add a photo and Lumina looks at it — the place, the light, the feeling — then matches it with songs and captions that fit the frame, ready for your story or reel.

## What it does

- **Real vision** — a free vision model (Vaaya Gemma 4 26B, image input, no card; Gemini free tier as an alternative) reads the photo's subject, scene and mood. Set `VAAYA_API_KEY` or `GEMINI_API_KEY` server-side (see `.env.example`). Without a key, Lumina falls back to reading colour, light and contrast in the browser.
- **Song matching** — ranked songs with a match percentage across English, Hindi and Tamil, filtered by language and genre.
- **Captions** — short, non-corny lines in minimal, poetic and playful tones, one-tap copy.
- **Settings** — language, mood override, genre and caption tone, updating results instantly.
- **Story preview** — your photo, caption and chosen song composed as a 9:16 draft.
- **Spotify-ready** — set `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` for live Spotify results; without them the curated catalogue is used. See `.env.example`.

With vision enabled, a downscaled copy of your photo is sent once for the reading and is not stored. Without it, only colour signals leave your browser.

## Run

```bash
npm install
npm run dev
```

## Stack

Next.js, React, TypeScript, Tailwind CSS. Deployed on Vercel.

A Morningstar project.
