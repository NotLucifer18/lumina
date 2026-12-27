import type { Analysis, Caption, Language, Mood, PhotoSignals, Song } from "./types";
import { CATALOG } from "./catalog";

/**
 * Mock/heuristic analysis from client-extracted colour signals.
 * Swap point: if VISION_API_KEY is set, call a multimodal model here and
 * return source:"vision-ai" with the same Analysis shape.
 */
export function analyzeSignals(sig: PhotoSignals): Analysis {
  const { brightness, warmth, saturation } = sig;
  let mood: Mood = "calm";
  let scene = "everyday moment";
  if (brightness < 0.32 && warmth < 0.1) { mood = "melancholic"; scene = "night / low light"; }
  else if (warmth > 0.35 && brightness > 0.45) { mood = "romantic"; scene = "golden hour / sunset"; }
  else if (saturation > 0.55 && brightness > 0.55) { mood = "joyful"; scene = "bright & colourful"; }
  else if (saturation > 0.45 && brightness <= 0.55) { mood = "energetic"; scene = "city / vibrant"; }
  else if (warmth <= 0.1 && brightness > 0.6) { mood = "dreamy"; scene = "soft daylight / sky"; }
  const energy = Math.min(1, Math.max(0.1, saturation * 0.6 + brightness * 0.4));
  const tags = [mood, scene.split(" /")[0],
    warmth > 0.2 ? "warm tones" : warmth < -0.1 ? "cool tones" : "neutral tones",
    brightness > 0.6 ? "bright" : brightness < 0.35 ? "moody light" : "soft light"];
  return { mood, scene, energy: Math.round(energy * 100) / 100, tags,
    reason: `${tags.join(" + ")} → ${mood} music fits this frame.`, source: "mock-heuristic" };
}

export function rankSongs(a: Analysis, language: Language, limit = 5): Song[] {
  return CATALOG
    .filter((song) => language === "any" || song.language === language)
    .map((song) => ({ song, score:
      (song.moods.includes(a.mood) ? 2 : 0) +
      (song.moods[0] === a.mood ? 1 : 0) -
      Math.abs(song.energy - a.energy) }))
    .sort((x, y) => y.score - x.score)
    .slice(0, limit)
    .map(({ song }) => ({ ...song,
      reason: `${a.tags[2]} + ${a.mood} mood → ${song.genre} like this.` }));
}

const CAPTIONS: Record<Mood, Caption[]> = {
  calm: [
    { tone: "minimal", text: "quiet, on purpose." },
    { tone: "poetic", text: "some days ask for nothing but light." },
    { tone: "playful", text: "do not disturb, vibing." }],
  joyful: [
    { tone: "minimal", text: "good day, no notes." },
    { tone: "poetic", text: "happiness looks good in this light." },
    { tone: "playful", text: "main character energy, apparently." }],
  melancholic: [
    { tone: "minimal", text: "still here." },
    { tone: "poetic", text: "the city keeps what we cannot say." },
    { tone: "playful", text: "sad hours, pretty frame." }],
  energetic: [
    { tone: "minimal", text: "loud in colour." },
    { tone: "poetic", text: "the night was moving, so was I." },
    { tone: "playful", text: "volume up, worries down." }],
  romantic: [
    { tone: "minimal", text: "golden, briefly." },
    { tone: "poetic", text: "the sky blushed first." },
    { tone: "playful", text: "sunset said hi." }],
  dreamy: [
    { tone: "minimal", text: "soft focus, real life." },
    { tone: "poetic", text: "half awake, fully here." },
    { tone: "playful", text: "clouds are just sky pillows." }],
};
export const captionsFor = (mood: Mood): Caption[] => CAPTIONS[mood];
