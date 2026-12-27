import type { Analysis, Settings, Song } from "./types";
import { songKey } from "./analyze";
const cache = new Map<string, { at: number; songs: Song[] }>();
const LANGQ: Record<string, string> = { english: "", hindi: "hindi", tamil: "tamil", telugu: "telugu", malayalam: "malayalam", kannada: "kannada", punjabi: "punjabi", bengali: "bengali", marathi: "marathi", urdu: "urdu", korean: "korean", japanese: "japanese", spanish: "spanish", french: "french", arabic: "arabic", russian: "russian", portuguese: "portuguese", italian: "italian", german: "german", chinese: "chinese", instrumental: "instrumental", any: "" };
/** Mood synonyms so search does not return the same chart hits for "sad song". */
const MOODQ: Record<string, string[]> = {
  calm: ["slow morning acoustic", "quiet piano folk", "gentle indie"],
  joyful: ["sunny indie pop", "feel good funk", "bright acoustic pop"],
  melancholic: ["sad indie folk", "lonely bedroom pop", "slowcore"],
  energetic: ["high energy dance", "punk rock workout", "festival electronic"],
  romantic: ["romantic acoustic ballad", "slow love song", "dreamy love indie"],
  dreamy: ["dream pop shoegaze", "ethereal ambient pop", "reverb indie"],
  nostalgic: ["nostalgic indie folk", "retro synthwave", "old school soul"],
  confident: ["confident hip hop", "boss r&b", "swagger rock"],
};
const SCENEQ: Record<string, string> = {
  sunset: "sunset drive", "city-night": "night drive city", city: "city walk",
  beach: "beach summer", mountains: "mountain folk", cafe: "coffee shop acoustic",
  portrait: "portrait aesthetic", rain: "rainy day", party: "party dance",
  home: "cozy home acoustic", road: "road trip", school: "school days indie",
  wedding: "wedding love", garden: "garden spring acoustic", snow: "winter piano", food: "cafe jazz",
};
function queries(a: Analysis, s: Settings): string[] {
  const lang = LANGQ[s.language] ?? "";
  const seed = Math.abs(Math.trunc(s.seed ?? 0));
  const moodQ = MOODQ[a.mood] ?? [a.mood];
  const genre = s.genre !== "any" ? s.genre : "";
  const niche = s.discovery === "known" ? "" : "underrated";
  const all = [
    `${genre || moodQ[seed % moodQ.length]} ${lang}`,
    `${SCENEQ[a.sceneKey ?? ""] ?? a.scene} ${genre || moodQ[(seed + 1) % moodQ.length]} ${lang}`,
    `${a.aesthetic ?? ""} ${genre || "indie"} ${niche} ${lang}`,
    `${moodQ[(seed + 2) % moodQ.length]} ${niche} ${lang}`,
    `${a.undertone ?? a.mood} ${genre || moodQ[(seed + 1) % moodQ.length]} ${lang}`,
  ];
  return [...new Set(all.map(x => x.replace(/\s+/g, " ").trim()).filter(Boolean))].slice(0, 4);
}
const JUNK = /\b(karaoke|tribute|made famous|cover version|ringtone|instrumental version|backing track)\b/i;
async function itunes(q: string, a: Analysis, s: Settings): Promise<Song[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=25&country=IN`;
  const res = await fetch(url, { signal: AbortSignal.timeout(4000), next: { revalidate: 86400 } } as RequestInit);
  if (!res.ok) return [];
  const j = await res.json();
  interface Row { trackName?: string; artistName?: string; collectionName?: string; releaseDate?: string; primaryGenreName?: string; trackViewUrl?: string; previewUrl?: string; artworkUrl100?: string }
  return ((j.results ?? []) as Row[])
    .filter(r => r.trackName && r.artistName && !JUNK.test(`${r.trackName} ${r.collectionName ?? ""}`))
    .map((r, i): Song => {
      const year = Number(String(r.releaseDate ?? "").slice(0, 4)) || 2020;
      return {
        title: r.trackName!, artist: r.artistName!,
        language: (s.language === "any" ? "english" : s.language) as Song["language"],
        moods: [a.mood], energy: a.energy,
        genre: s.genre !== "any" ? s.genre : String(r.primaryGenreName ?? "music").toLowerCase(),
        scenes: a.sceneKey ? [a.sceneKey] : [], aesthetics: a.aesthetic ? [a.aesthetic] : [],
        era: year < 2000 ? "classic" : year < 2010 ? "2000s" : year < 2020 ? "2010s" : "recent", year,
        // Search rank is a rough fame proxy: top hits are the obvious ones.
        fame: Math.max(.3, .78 - i * .022),
        note: `live find for “${q}”`, reason: "", match: 0,
        spotifyUrl: `https://open.spotify.com/search/${encodeURIComponent(`${r.trackName} ${r.artistName}`)}`,
        appleUrl: r.trackViewUrl, previewUrl: r.previewUrl ?? null,
        image: r.artworkUrl100?.replace("100x100", "300x300") ?? null, live: true,
      };
    });
}
export async function liveSongs(a: Analysis, s: Settings): Promise<Song[]> {
  const qs = queries(a, s);
  const key = qs.join("|");
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.songs;
  try {
    const all = (await Promise.all(qs.map(q => itunes(q, a, s).catch(() => [])))).flat();
    const seen = new Set<string>();
    const songs = all.filter(x => { const k = songKey(x); if (seen.has(k)) return false; seen.add(k); return true; });
    cache.set(key, { at: Date.now(), songs });
    if (cache.size > 64) { const oldest = [...cache].sort((x, y) => x[1].at - y[1].at)[0]; if (oldest) cache.delete(oldest[0]); }
    return songs;
  } catch { return []; }
}
