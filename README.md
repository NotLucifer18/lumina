# Lumina

Your photo already knows its song. Lumina finds it.

Add a photo and Lumina looks at it — the place, the light, the feeling — then matches it with songs and captions that fit the frame, ready for your story or reel.

## What it does

- **Private by default** — real AI vision runs on your device: CLIP (`Xenova/clip-vit-base-patch32`, quantized, via Transformers.js) reads the photo's scene and mood in the browser. The model downloads once and is cached; your photo never leaves the device.
- **Cloud toggle** — optionally, a free cloud vision model (Vaaya Gemma 4 26B, image input, no card; Gemini free tier as an alternative) reads a small copy of the photo once. Set `VAAYA_API_KEY` or `GEMINI_API_KEY` server-side (see `.env.example`). Without a key, cloud mode falls back to colour, light and contrast.
- **Song matching** — 139 curated songs (many hidden gems: Lana, Mitski, Prateek Kuhad, Sid Sriram, city-pop, classics) plus live iTunes catalogue search (real tracks, previews, artwork; Spotify search too when credentials are set). Ranked on mood, scene, aesthetic, light, energy, era and fame, with a plain reason per song.
- **Deeper reading** — on-device CLIP checks mood (incl. nostalgic/confident), scene, aesthetic and light with ensemble prompts, blended with colour/contrast signals. Cloud prompt returns the same rich fields.
- **Captions** — short, non-corny lines in minimal, poetic and playful tones, one-tap copy.
- **Settings** — language (English/Hindi/Tamil/Korean/Japanese/Urdu/instrumental), mood, genre, discovery (hidden/underrated/known), era, aesthetic, energy, count and caption tone.
- **Story preview** — your photo, caption and chosen song composed as a 9:16 draft; tap any song or caption to swap it in, then save/share it as a 1080×1920 image.
- **Previews & saved songs** — 30-second previews play inline; saved songs and your settings stay on your device.
- **No repeats** — recently shown songs sit out and "Different ones" rotates niche picks instead of returning the same list.
- **Spotify-ready** — set `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` for live Spotify results; without them the curated catalogue is used. See `.env.example`.

On-device mode: your photo never leaves your browser. Cloud mode: a downscaled copy is sent once for the reading and is not stored.

## Run

```bash
npm install
npm run dev
```

## Stack

Next.js, React, TypeScript, Tailwind CSS. Deployed on Vercel.

A Morningstar project.
