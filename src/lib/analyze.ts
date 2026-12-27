import type { Analysis, Caption, CaptionTone, Mood, PhotoSignals, Settings, Song } from "./types";
import { CATALOG } from "./catalog";

export function analyzeSignals(sig: PhotoSignals, moodOverride: Mood | "auto" = "auto"): Analysis {
  const { brightness: b, warmth: w, saturation: s } = sig;
  const contrast = sig.contrast ?? 0.4;
  let mood: Mood = "calm", scene = "everyday moment";
  if (b < 0.3) { mood = w > 0.25 ? "romantic" : "melancholic"; scene = w > 0.25 ? "dusk / warm low light" : "night / low light"; }
  else if (w > 0.32 && b > 0.42) { mood = "romantic"; scene = "golden hour"; }
  else if (s > 0.52 && b > 0.55) { mood = "joyful"; scene = "bright and colourful"; }
  else if (s > 0.42 && contrast > 0.45) { mood = "energetic"; scene = "city / vibrant"; }
  else if (b > 0.62 && s < 0.45) { mood = "dreamy"; scene = "soft daylight"; }
  else if (b < 0.45 && s < 0.35) { mood = "melancholic"; scene = "quiet / muted"; }
  if (moodOverride !== "auto") mood = moodOverride;
  const energy = Math.round(Math.min(1, Math.max(0.08, s * 0.55 + b * 0.3 + contrast * 0.25)) * 100) / 100;
  const tags = [mood, scene, w > 0.2 ? "warm tones" : w < -0.1 ? "cool tones" : "neutral tones",
    b > 0.62 ? "bright" : b < 0.32 ? "moody light" : "soft light",
    s > 0.5 ? "vivid colour" : s < 0.28 ? "muted colour" : "balanced colour"];
  return { mood, scene, energy, tags, source: "colour", palette: sig.dominantColors.slice(0, 5),
    reason: `This frame reads ${tags[2]}, ${tags[3]} and ${tags[4]} — a ${mood} track will sit naturally under it.` };
}

export function rankSongs(a: Analysis, settings: Settings, limit = 6): Song[] {
  const pool = CATALOG.filter((x) =>
    (settings.language === "any" || x.language === settings.language) &&
    (settings.genre === "any" || x.genre === settings.genre));
  const scored = (pool.length ? pool : CATALOG).map((song) => {
    const moodScore = song.moods[0] === a.mood ? 55 : song.moods.includes(a.mood) ? 38 : 8;
    const energyScore = Math.round((1 - Math.abs(song.energy - a.energy)) * 35);
    const genreScore = settings.genre !== "any" && song.genre === settings.genre ? 10 : 5;
    return { song, match: Math.min(99, moodScore + energyScore + genreScore) };
  }).sort((x, y) => y.match - x.match).slice(0, limit);
  return scored.map(({ song, match }) => ({ ...song, match,
    reason: `${match}% match · ${song.genre} · ${song.moods.join(", ")} energy for a ${a.mood} frame.` }));
}

const C: Record<Mood, Caption[]> = {
  calm: [["minimal","quiet, on purpose."],["minimal","less, but better."],["poetic","some days ask for nothing but light."],["poetic","peace looks like this."],["playful","do not disturb, vibing."],["playful","soft launch: my calm era."]],
  joyful: [["minimal","good day, no notes."],["minimal","exactly where I wanted to be."],["poetic","happiness looks good in this light."],["poetic","the day kept its promise."],["playful","main character energy, apparently."],["playful","smiling in 4K."]],
  melancholic: [["minimal","still here."],["minimal","somewhere between then and now."],["poetic","the city keeps what we cannot say."],["poetic","missing something I cannot name."],["playful","sad hours, pretty frame."],["playful","romanticising the ache again."]],
  energetic: [["minimal","loud in colour."],["minimal","no slow days."],["poetic","the night was moving, so was I."],["poetic","electric, briefly."],["playful","volume up, worries down."],["playful","catch me if the beat drops."]],
  romantic: [["minimal","golden, briefly."],["minimal","you, in this light."],["poetic","the sky blushed first."],["poetic","love, at golden hour."],["playful","sunset said hi."],["playful","soft for you, obviously."]],
  dreamy: [["minimal","soft focus, real life."],["minimal","half awake, fully here."],["poetic","the light was dreaming too."],["poetic","somewhere above the noise."],["playful","clouds are just sky pillows."],["playful","in my soft era."]],
} as unknown as Record<Mood, Caption[]>;
export function captionsFor(mood: Mood, tone: CaptionTone = "any"): Caption[] {
  const all = (C[mood] as unknown as [Caption["tone"], string][]).map(([t, text]) => ({ tone: t, text }));
  return tone === "any" ? all : all.filter((c) => c.tone === tone);
}
