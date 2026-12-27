# Lumina — HackSprint 3.0 · Open Innovation

**Tagline:** Your photo already knows its song. Lumina finds it.

**One line:** Upload a photo, Lumina reads its mood, scene and colours with AI, then recommends the perfect song and caption for your story or reel.

---

## Copy-paste submission

### Project name
Lumina

### Track
Open Innovation

### Problem
Everyone takes photos worth posting, then gets stuck on the same two questions: *which song fits this?* and *what caption do I write?* People scroll through trending audio for 10–20 minutes, pick something that doesn't match the mood, or give up and post without music. The photo is ready in seconds; the song and caption take longer than taking the photo. There is no tool that looks at *your* photo and answers both questions at once.

### Solution
Lumina turns a photo into a ready-to-post story/reel in seconds:

1. **Upload a photo** — a sunset, a selfie, a café shot, a trip picture, anything.
2. **AI reads the photo** — mood (calm, joyful, melancholic, energetic), scene (beach, city night, nature, portrait), dominant colours, lighting and time of day.
3. **Get matched songs** — ranked song recommendations that fit that exact mood and scene, with a one-line reason for each ("warm sunset tones + calm mood → soft acoustic").
4. **Get captions** — short, non-corny captions in different tones (minimal, poetic, playful) written for that photo.
5. **Post it** — preview the photo with the song and caption together, copy the caption, and open the song to add it to your story/reel.

### Key features
- **Photo mood & scene detection** — vision AI extracts mood, scene, colours and vibe tags from any image.
- **Smart song matching** — songs ranked by mood, energy, genre and language preference, not just what's trending.
- **Caption generator** — multiple caption styles per photo, short and natural, never generic.
- **Vibe preview** — see your photo with the suggested song playing and caption overlaid, like a story draft.
- **Language & taste filters** — English, Hindi, Tamil and more; sad, happy, aesthetic, attitude — your pick.
- **Save & history** — keep your favourite photo–song pairs and reuse them.
- **Works for everyone** — students, creators, travellers, anyone who posts stories/reels.

### How it works (tech)
- **Frontend:** Next.js + React, mobile-first design (most users post from phones), Tailwind CSS.
- **Backend:** Next.js API routes / Node.js.
- **Vision AI:** a multimodal vision model analyses the uploaded image and returns structured tags — mood, scene, colours, energy level, suggested genres.
- **Song matching:** tags are matched against a curated song catalogue with mood/energy/genre metadata, plus Spotify API search for live tracks, preview audio and links.
- **Captions:** an LLM generates captions from the same photo tags, in selectable tones.
- **Database & storage:** PostgreSQL (via Supabase) for users, history and saved pairs; image uploads handled securely and not stored longer than needed.
- **Deployment:** Vercel.

### MVP — what we will build in 36 hours
- Photo upload (drag-and-drop + mobile camera/gallery).
- AI mood/scene/colour analysis with visible tags.
- Top 5 song recommendations with reasons, playable previews and Spotify links.
- 6 caption options across 3 tones, one-tap copy.
- Story-style preview card combining photo + song + caption.
- Language filter (English / Hindi / Tamil).
- Deployed live demo with sample photos for judges to try instantly.

This MVP is deliberately small and demoable: a judge uploads any photo and gets a song + caption in under 10 seconds.

### Why Lumina wins
- **Universal problem:** anyone who has posted a story has felt it. No explanation needed — the demo explains itself in 5 seconds.
- **Emotional, not just functional:** it matches *feelings*, which is why people choose songs in the first place.
- **Built for how people actually post:** mobile-first, seconds not minutes, caption included.
- **Extensible:** the same engine grows into reels, playlists and creator tools.

### Future scope
- **Video/reel support** — analyse a short clip and suggest trending audio that fits its pacing.
- **Direct posting** — share straight to Instagram/TikTok stories with song attached.
- **Personal taste profile** — learn from your saved pairs and Spotify listening to match *your* taste, not just the photo.
- **Playlist from a trip** — upload 20 photos, get one playlist that tells the whole trip.
- **Creator mode** — batch captions + audio for a week of content, brand-safe options.
- **Regional music depth** — deeper Tamil, Hindi, Malayalam, Telugu and indie catalogues.

### Team fit
We build full-stack and AI products — Next.js web apps, Python bots, ML models, PostgreSQL/MongoDB and Docker — and we post stories and reels ourselves, so we are building the tool we personally need every week.

---

## Short version (if a field has a character limit)

**Lumina — your photo already knows its song.** Upload a photo and Lumina's AI reads its mood, scene and colours, then recommends the perfect song and a short, natural caption for your story or reel. No more scrolling trending audio for 20 minutes or posting without music. Built with Next.js, vision AI for mood/scene detection, LLM captions, and Spotify for live songs and previews. In 36 hours we will ship a live MVP: photo upload → mood tags → top 5 songs with reasons → captions in 3 tones → story-style preview. Future: video support, direct posting, personal taste profiles, and trip playlists. Open Innovation, because the problem belongs to everyone who posts.
