
import type { Analysis, Caption, CaptionTone, Mood, PhotoSignals, Settings, Song } from "./types";
import { CATALOG } from "./catalog";

export function analyzeSignals(sig: PhotoSignals, moodOverride: Mood | "auto" = "auto"): Analysis {
  const { brightness: b, warmth: w, saturation: s } = sig;
  const contrast = sig.contrast ?? 0.4;
  let mood: Mood = "calm", scene = "everyday moment", sceneKey = "home", aesthetic = "soft", light = "soft light";
  if (b < 0.3) { mood = w > 0.25 ? "romantic" : "melancholic"; scene = w > 0.25 ? "dusk / warm low light" : "night / low light"; sceneKey = w > 0.25 ? "sunset" : "city-night"; aesthetic = "soft-dark"; light = "low light"; }
  else if (w > 0.32 && b > 0.42) { mood = "romantic"; scene = "golden hour"; sceneKey = "sunset"; aesthetic = "golden"; light = "golden hour"; }
  else if (s > 0.52 && b > 0.55) { mood = "joyful"; scene = "bright and colourful"; sceneKey = "party"; aesthetic = "pastel"; light = "bright daylight"; }
  else if (s > 0.42 && contrast > 0.45) { mood = "energetic"; scene = "city / vibrant"; sceneKey = "city"; aesthetic = "neon"; light = "hard light"; }
  else if (b > 0.62 && s < 0.45) { mood = "dreamy"; scene = "soft daylight"; sceneKey = "beach"; aesthetic = "ethereal"; light = "soft daylight"; }
  else if (b < 0.45 && s < 0.35) { mood = "melancholic"; scene = "quiet / muted"; sceneKey = "rain"; aesthetic = "film"; light = "muted light"; }
  if (moodOverride !== "auto") mood = moodOverride;
  const energy = Math.round(Math.min(1, Math.max(0.08, s * 0.55 + b * 0.3 + contrast * 0.25)) * 100) / 100;
  const tags = [mood, scene, w > 0.2 ? "warm tones" : w < -0.1 ? "cool tones" : "neutral tones",
    b > 0.62 ? "bright" : b < 0.32 ? "moody light" : "soft light",
    s > 0.5 ? "vivid colour" : s < 0.28 ? "muted colour" : "balanced colour"];
  return { mood, scene, sceneKey, aesthetic, light, emotion: mood, energy, tags, source: "colour", palette: sig.dominantColors.slice(0, 5),
    reason: `This frame reads ${tags[2]}, ${tags[3]} and ${tags[4]} — a ${mood} track will sit naturally under it.` };
}

const NEAR: Partial<Record<Mood, Mood[]>> = {
  nostalgic: ["melancholic", "romantic", "dreamy"], dreamy: ["calm", "romantic", "nostalgic"],
  romantic: ["dreamy", "calm", "nostalgic"], melancholic: ["nostalgic", "dreamy", "calm"],
  confident: ["energetic", "joyful"], energetic: ["joyful", "confident"],
  joyful: ["energetic", "romantic"], calm: ["dreamy", "romantic"],
};

export function scoreSong(song: Song, a: Analysis, settings: Settings): { match: number; why: string[] } {
  const why: string[] = [];
  let score = 0;
  if (song.moods[0] === a.mood) { score += 34; why.push(`${a.mood} at its core`); }
  else if (song.moods.includes(a.mood)) { score += 26; why.push(`${a.mood} running through it`); }
  else if (song.moods.some(m => (NEAR[a.mood] ?? []).includes(m))) { score += 14; why.push(`close to ${a.mood}`); }
  const sceneKey = a.sceneKey ?? "";
  if (sceneKey && song.scenes.includes(sceneKey)) { score += 18; why.push(`made for ${a.scene}`); }
  else if (song.scenes.some(s => a.tags.join(" ").includes(s))) { score += 8; why.push("scene fits"); }
  const aes = settings.aesthetic !== "any" ? settings.aesthetic : a.aesthetic;
  if (aes && song.aesthetics.includes(aes)) { score += 12; why.push(`${aes} aesthetic`); }
  const eDiff = Math.abs(song.energy - a.energy);
  score += Math.round((1 - eDiff) * 18);
  if (eDiff < 0.15) why.push("energy matches the frame");
  if (settings.era !== "any" && song.era === settings.era) { score += 8; why.push(`${song.era} era`); }
  if (a.eraFeel && song.era === a.eraFeel) score += 5;
  if (settings.discovery === "hidden") { score += Math.round((1 - song.fame) * 14); if (song.fame < 0.45) why.push("hidden gem, rarely posted"); }
  else if (settings.discovery === "underrated") { score += song.fame < 0.65 ? 10 : 0; if (song.fame < 0.65) why.push("underrated pick"); }
  else if (settings.discovery === "known") { score += Math.round(song.fame * 10); if (song.fame > 0.7) why.push("everyone will know it"); }
  else score += Math.round((1 - song.fame) * 6); // gentle nudge away from the obvious
  if (settings.genre !== "any" && song.genre === settings.genre) score += 6;
  if (song.live) score -= 13; // curated metadata is richer than a search hit
  return { match: Math.max(41, Math.min(99, score)), why };
}

export function rankSongs(a: Analysis, settings: Settings, pool: Song[] = CATALOG): Song[] {
  const limit = Math.min(12, Math.max(3, settings.count || 8));
  let filtered = pool.filter(x =>
    (settings.language === "any" || x.language === settings.language) &&
    (settings.genre === "any" || x.genre === settings.genre) &&
    (settings.era === "any" || x.era === settings.era) &&
    (settings.aesthetic === "any" || x.aesthetics.includes(settings.aesthetic)) &&
    (settings.energy === "any" || (settings.energy === "low" ? x.energy < 0.42 : settings.energy === "medium" ? x.energy >= 0.38 && x.energy <= 0.68 : x.energy > 0.62)) &&
    (settings.discovery !== "hidden" || x.fame < 0.62) &&
    (settings.discovery !== "known" || x.fame > 0.55));
  if (filtered.length < limit) filtered = pool.filter(x => settings.language === "any" || x.language === settings.language);
  if (!filtered.length) filtered = pool;
  const scored = filtered.map(song => ({ song, ...scoreSong(song, a, settings) }))
    .sort((x, y) => y.match - x.match);
  // diversity: at most 2 per artist, then fill
  const picked: typeof scored = []; const perArtist = new Map<string, number>();
  for (const item of scored) {
    const n = perArtist.get(item.song.artist) ?? 0;
    if (n >= 2 && picked.length < limit - 2) continue;
    picked.push(item); perArtist.set(item.song.artist, n + 1);
    if (picked.length >= limit) break;
  }
  return picked.map(({ song, match, why }) => ({ ...song, match,
    reason: `${why.slice(0, 3).join(" · ")} — ${song.note}.` }));
}

const C: Record<string, Caption[]> = {
  calm: [["minimal","quiet, on purpose."],["minimal","less, but better."],["poetic","some days ask for nothing but light."],["poetic","peace looks like this."],["playful","do not disturb, vibing."],["playful","soft launch: my calm era."]],
  joyful: [["minimal","good day, no notes."],["minimal","exactly where I wanted to be."],["poetic","happiness looks good in this light."],["poetic","the day kept its promise."],["playful","main character energy, apparently."],["playful","smiling in 4K."]],
  melancholic: [["minimal","still here."],["minimal","somewhere between then and now."],["poetic","the city keeps what we cannot say."],["poetic","missing something I cannot name."],["playful","sad hours, pretty frame."],["playful","romanticising the ache again."]],
  energetic: [["minimal","loud in colour."],["minimal","no slow days."],["poetic","the night was moving, so was I."],["poetic","electric, briefly."],["playful","volume up, worries down."],["playful","catch me if the beat drops."]],
  romantic: [["minimal","golden, briefly."],["minimal","you, in this light."],["poetic","the sky blushed first."],["poetic","love, at golden hour."],["playful","sunset said hi."],["playful","soft for you, obviously."]],
  dreamy: [["minimal","soft focus, real life."],["minimal","half awake, fully here."],["poetic","the light was dreaming too."],["poetic","somewhere above the noise."],["playful","clouds are just sky pillows."],["playful","in my soft era."]],
  nostalgic: [["minimal","take me back."],["minimal","old light, same heart."],["poetic","some years never really leave."],["poetic","memory, in warm tones."],["playful","vintage me was cooler."],["playful","throwback but make it now."]],
  confident: [["minimal","know my worth."],["minimal","unbothered, well lit."],["poetic","I arrived like weather."],["poetic","soft face, sharp edges."],["playful","main character, confirmed."],["playful","too cool for captions."]],
} as unknown as Record<string, Caption[]>;
export function captionsFor(mood: Mood, tone: CaptionTone = "any"): Caption[] {
  const all = ((C[mood] ?? C.calm) as unknown as [Caption["tone"], string][]).map(([t, text]) => ({ tone: t, text }));
  return tone === "any" ? all : all.filter(c => c.tone === tone);
}
