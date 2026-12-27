import type { Song } from "./types";
// Curated fallback catalogue. Real Spotify results replace/augment this
// when SPOTIFY_CLIENT_ID/SECRET are set (see src/lib/spotify.ts).
const q = (title: string, artist: string) =>
  `https://open.spotify.com/search/${encodeURIComponent(`${title} ${artist}`)}`;
const s = (title: string, artist: string, language: Song["language"], moods: Song["moods"], energy: number, genre: string): Song => ({
  title, artist, language, moods, energy, genre, reason: "", spotifyUrl: q(title, artist),
});
export const CATALOG: Song[] = [
  s("Golden Hour", "JVKE", "english", ["romantic", "dreamy", "calm"], 0.45, "pop"),
  s("Sunset Lover", "Petit Biscuit", "english", ["dreamy", "calm"], 0.35, "electronic"),
  s("Perfect", "Ed Sheeran", "english", ["romantic", "calm"], 0.3, "acoustic"),
  s("Levitating", "Dua Lipa", "english", ["joyful", "energetic"], 0.85, "pop"),
  s("Blinding Lights", "The Weeknd", "english", ["energetic", "joyful"], 0.9, "synth-pop"),
  s("Someone Like You", "Adele", "english", ["melancholic", "calm"], 0.25, "soul"),
  s("Lovely", "Billie Eilish, Khalid", "english", ["melancholic", "dreamy"], 0.3, "alt-pop"),
  s("Midnight City", "M83", "english", ["dreamy", "energetic"], 0.75, "electronic"),
  s("Kesariya", "Arijit Singh", "hindi", ["romantic", "dreamy"], 0.45, "bollywood"),
  s("Tum Hi Ho", "Arijit Singh", "hindi", ["romantic", "melancholic"], 0.3, "bollywood"),
  s("Ilahi", "Arijit Singh", "hindi", ["joyful", "energetic"], 0.7, "bollywood"),
  s("Agar Tum Saath Ho", "Alka Yagnik, Arijit Singh", "hindi", ["melancholic", "romantic"], 0.3, "bollywood"),
  s("Kar Gayi Chull", "Badshah, Neha Kakkar", "hindi", ["joyful", "energetic"], 0.95, "bollywood"),
  s("Vaathi Coming", "Anirudh Ravichander", "tamil", ["energetic", "joyful"], 0.95, "kollywood"),
  s("Munbe Vaa", "Shreya Ghoshal, Naresh Iyer", "tamil", ["romantic", "dreamy"], 0.4, "kollywood"),
  s("Kanave Kanave", "Anirudh Ravichander", "tamil", ["melancholic", "dreamy"], 0.3, "kollywood"),
  s("Aalaporan Tamizhan", "A. R. Rahman", "tamil", ["energetic", "joyful"], 0.85, "kollywood"),
  s("Enna Solla Pogirai", "Shankar Mahadevan", "tamil", ["romantic", "calm"], 0.4, "kollywood"),
];
