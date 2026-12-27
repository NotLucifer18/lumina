export type Mood = "calm" | "joyful" | "melancholic" | "energetic" | "romantic" | "dreamy";
export type Language = "any" | "english" | "hindi" | "tamil";
export interface PhotoSignals {
  dominantColors: string[];
  brightness: number; // 0..1
  warmth: number; // -1 cool .. 1 warm
  saturation: number; // 0..1
  fileName?: string;
}
export interface Analysis {
  mood: Mood;
  scene: string;
  energy: number; // 0..1
  tags: string[];
  reason: string;
  source: "mock-heuristic" | "vision-ai";
}
export interface Song {
  title: string; artist: string; language: Exclude<Language, "any">;
  moods: Mood[]; energy: number; genre: string; reason: string;
  spotifyUrl: string; previewUrl?: string | null; image?: string | null;
}
export interface Caption { tone: "minimal" | "poetic" | "playful"; text: string; }
export interface AnalyzeResponse { analysis: Analysis; songs: Song[]; captions: Caption[]; }
