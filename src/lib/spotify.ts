import type { Analysis, Language, Song } from "./types";
/**
 * Spotify-ready: Client Credentials flow (server-side only).
 * Returns [] when credentials are absent so callers fall back to the
 * curated catalogue — the app must demo with zero setup.
 */
let cached: { token: string; expires: number } | null = null;
async function token(): Promise<string | null> {
  const id = process.env.SPOTIFY_CLIENT_ID, secret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (cached && cached.expires > Date.now()) return cached.token;
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded",
      Authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64") },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) return null;
  const j = await res.json();
  cached = { token: j.access_token, expires: Date.now() + (j.expires_in - 60) * 1000 };
  return cached.token;
}
export async function spotifySongs(a: Analysis, language: Language): Promise<Song[]> {
  const t = await token();
  if (!t) return [];
  const lang = language === "any" ? "" : ` ${language}`;
  const query = `${a.mood} ${a.scene.split(" /")[0]}${lang}`;
  const res = await fetch(
    `https://api.spotify.com/v1/search?type=track&limit=5&q=${encodeURIComponent(query)}`,
    { headers: { Authorization: `Bearer ${t}` } });
  if (!res.ok) return [];
  const j = await res.json();
  return (j.tracks?.items ?? []).map((tr: any): Song => ({
    title: tr.name,
    artist: tr.artists.map((x: any) => x.name).join(", "),
    language: language === "any" ? "english" : language,
    moods: [a.mood], energy: a.energy, genre: "spotify",
    match: 90, reason: `Live Spotify match for ${a.mood} / ${a.scene}.`,
    spotifyUrl: tr.external_urls.spotify,
    previewUrl: tr.preview_url ?? null,
    image: tr.album?.images?.[0]?.url ?? null,
  }));
}
