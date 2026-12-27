# Lumina

Your photo already knows its song. Lumina finds it.

Add a photo and Lumina reads its light, colour and contrast in your browser, then matches it with songs and captions that fit the frame — ready for your story or reel.

## What it does

- **Photo analysis** — dominant palette, brightness, warmth, saturation and contrast become a mood, scene and energy reading.
- **Song matching** — ranked songs with a match percentage across English, Hindi and Tamil, filtered by language and genre.
- **Captions** — short, non-corny lines in minimal, poetic and playful tones, one-tap copy.
- **Settings** — language, mood override, genre and caption tone, updating results instantly.
- **Story preview** — your photo, caption and chosen song composed as a 9:16 draft.
- **Spotify-ready** — set `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` for live Spotify results; without them the curated catalogue is used. See `.env.example`.

Your photo never leaves your browser — only colour signals are sent to the API.

## Run

```bash
npm install
npm run dev
```

## Stack

Next.js, React, TypeScript, Tailwind CSS. Deployed on Vercel.

A Morningstar project.
