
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

/** Stable identity for a track, ignoring edition noise that made the same
 * song reappear as a "new" pick (remaster / feat. / sped-up / live...). */
export function songKey(song: Pick<Song, "title" | "artist">): string {
  const clean = (v: string) => v.toLowerCase().normalize("NFKD")
    .replace(/\((?:feat\.?|ft\.?|with)[^)]*\)/g, " ")
    .replace(/\b(?:remaster(?:ed)?|sped up|slowed(?: \+ reverb)?|reverb|live|acoustic|version|edit|mix|official audio|lyrics?)\b/g, " ")
    .replace(/[^a-z0-9\u0900-\u097f\u0b80-\u0bff]+/g, " ").trim().replace(/\s+/g, " ");
  // First billed artist only: "A, B" and "A" are the same recording here.
  return `${clean(song.title)}|${clean(song.artist.split(/,|&| feat\.? | ft\.? /i)[0])}`;
}

function hash(v: string): number {
  let h = 2166136261;
  for (let i = 0; i < v.length; i++) { h ^= v.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}

export function scoreSong(song: Song, a: Analysis, settings: Settings): { match: number; why: string[] } {
  const why: string[] = [];
  let score = 0;
  const liveGuess = !!song.live; // live hits inherit the query mood, so discount that evidence
  if (song.moods[0] === a.mood) { score += liveGuess ? 17 : 34; if (!liveGuess) why.push(`${a.mood} at its core`); }
  else if (song.moods.includes(a.mood)) { score += 26; why.push(`${a.mood} running through it`); }
  else if (song.moods.some(m => (NEAR[a.mood] ?? []).includes(m))) { score += 13; why.push(`close to ${a.mood}`); }
  else score -= 10; // wrong feeling entirely — niche is not an excuse
  const under = a.undertone;
  if (under && under !== a.mood && song.moods.includes(under)) { score += 9; why.push(`${under} underneath, like the frame`); }
  const sceneKey = a.sceneKey ?? "";
  if (sceneKey && song.scenes.includes(sceneKey)) { score += liveGuess ? 6 : 17; if (!liveGuess) why.push(`made for ${a.scene}`); }
  const aes = settings.aesthetic !== "any" ? settings.aesthetic : a.aesthetic;
  if (aes && song.aesthetics.includes(aes)) { score += liveGuess ? 4 : 11; if (!liveGuess) why.push(`${aes} aesthetic`); }
  if (a.light === "golden hour" && song.aesthetics.includes("golden")) score += 5;
  if (a.light === "night" && (song.aesthetics.includes("neon") || song.aesthetics.includes("soft-dark"))) score += 5;
  const eDiff = Math.abs(song.energy - a.energy);
  score += Math.round((1 - eDiff) * (liveGuess ? 6 : 17));
  if (!liveGuess && eDiff < 0.13) why.push("energy matches the frame");
  if (settings.era !== "any" && song.era === settings.era) { score += 7; why.push(`${song.era} era`); }
  if (a.eraFeel && song.era === a.eraFeel) score += 4;
  // Discovery: default is now genuinely niche-leaning, not "famous with a nudge".
  if (settings.discovery === "hidden") { score += Math.round((1 - song.fame) * 18); if (song.fame < 0.45) why.push("hidden gem, rarely posted"); }
  else if (settings.discovery === "underrated") { score += Math.round((1 - song.fame) * 12); if (song.fame < 0.6) why.push("underrated pick"); }
  else if (settings.discovery === "known") { score += Math.round(song.fame * 10); if (song.fame > 0.7) why.push("everyone will know it"); }
  else if (settings.discovery === "any") score += Math.round((1 - song.fame) * 5);
  else {
    score += Math.round((1 - song.fame) * 13);
    if (song.fame > 0.72) score -= Math.round((song.fame - 0.72) * 55); // the obvious chart pick does not lead a mixed list
    if (song.fame < 0.42) why.push("a quieter find, not the obvious one");
  }
  if (settings.genre !== "any" && song.genre === settings.genre) score += 7;
  if (liveGuess && song.previewUrl) score += 3;
  return { match: Math.max(38, Math.min(98, score)), why };
}

export function rankSongs(a: Analysis, settings: Settings, pool: Song[] = CATALOG): Song[] {
  const limit = Math.min(12, Math.max(3, settings.count || 8));
  const seed = settings.seed ?? 0;
  // 1) De-dupe the pool itself (curated copy wins: richer metadata, then preview/artwork).
  const byKey = new Map<string, Song>();
  for (const song of pool) {
    const k = songKey(song); const prev = byKey.get(k);
    const rank = (x: Song) => (x.live ? 0 : 4) + (x.previewUrl ? 2 : 0) + (x.image ? 1 : 0);
    if (!prev || rank(song) > rank(prev)) byKey.set(k, song);
  }
  const unique = [...byKey.values()];
  const excluded = new Set((settings.exclude ?? []).slice(0, 80));
  const passes = (x: Song, strict: boolean) =>
    (settings.language === "any" || x.language === settings.language) &&
    (!strict || settings.genre === "any" || x.genre === settings.genre) &&
    (!strict || settings.era === "any" || x.era === settings.era) &&
    (!strict || settings.aesthetic === "any" || x.aesthetics.includes(settings.aesthetic)) &&
    (!strict || settings.energy === "any" || (settings.energy === "low" ? x.energy < 0.45 : settings.energy === "medium" ? x.energy >= 0.36 && x.energy <= 0.7 : x.energy > 0.6)) &&
    (settings.discovery !== "hidden" || x.fame < 0.66) &&
    (settings.discovery !== "known" || x.fame > 0.5);
  let filtered = unique.filter(x => passes(x, true));
  if (filtered.length < limit) filtered = unique.filter(x => passes(x, false));
  if (!filtered.length) filtered = unique;
  // 2) Recently shown songs sit out — unless that would starve the list.
  const fresh = filtered.filter(x => !excluded.has(songKey(x)));
  if (fresh.length >= Math.min(limit, 5)) filtered = fresh;

  // 3) Seeded exploration inside the relevant band: same photo + "show me
  //    different ones" (seed bump) rotates picks instead of repeating the
  //    deterministic top 8, while weak matches never jump the queue.
  const explore = settings.discovery === "known" ? 4 : settings.discovery === "hidden" ? 13 : 9;
  const scored = filtered.map(song => {
    const base = scoreSong(song, a, settings);
    const jitter = (hash(`${seed}|${a.mood}|${a.sceneKey ?? ""}|${songKey(song)}`) - 0.5) * 2 * explore;
    return { song, match: base.match, why: base.why, rank: base.match + jitter };
  }).filter(x => x.match >= 52).sort((x, y) => y.rank - x.rank);
  const candidates = scored.length >= 3 ? scored : filtered
    .map(song => ({ song, ...scoreSong(song, a, settings), rank: 0 })).sort((x, y) => y.match - x.match);

  // 4) Maximal-marginal-relevance pick: relevance minus sameness with what is
  //    already chosen (artist, genre, era, language, scene, aesthetic).
  const picked: typeof candidates = [];
  const rest = [...candidates];
  while (picked.length < limit && rest.length) {
    let bestI = 0, bestV = -Infinity;
    for (let i = 0; i < rest.length; i++) {
      const c = rest[i]; let v = c.rank || c.match;
      for (const p of picked) {
        if (c.song.artist.toLowerCase() === p.song.artist.toLowerCase()) v -= 26;
        if (c.song.genre === p.song.genre) v -= 5;
        if (c.song.era === p.song.era) v -= 2;
        if (settings.language === "any" && c.song.language === p.song.language) v -= 3;
        if (c.song.scenes.some(x => p.song.scenes.includes(x))) v -= 2;
        if (c.song.aesthetics.some(x => p.song.aesthetics.includes(x))) v -= 2;
      }
      if (v > bestV) { bestV = v; bestI = i; }
    }
    picked.push(rest.splice(bestI, 1)[0]);
  }
  // Present best-first by true match, not by exploration order.
  picked.sort((x, y) => y.match - x.match);
  return picked.map(({ song, match, why }) => ({ ...song, match,
    reason: `${(why.length ? why.slice(0, 3) : [`fits the ${a.mood} reading`]).join(" · ")} — ${song.note}.` }));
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
export function captionsFor(mood: Mood, tone: CaptionTone = "any", seed = 0): Caption[] {
  const all = ((C[mood] ?? C.calm) as unknown as [Caption["tone"], string][]).map(([t, text]) => ({ tone: t, text }));
  const list = tone === "any" ? all : all.filter(c => c.tone === tone);
  if (list.length < 2) return list;
  const at = Math.abs(Math.trunc(seed)) % list.length;
  return [...list.slice(at), ...list.slice(0, at)];
}
