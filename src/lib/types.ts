export type Mood = "calm" | "joyful" | "melancholic" | "energetic" | "romantic" | "dreamy";
export type Language = "any" | "english" | "hindi" | "tamil";
export type CaptionTone = "any" | "minimal" | "poetic" | "playful";
export interface Settings { language: Language; mood: Mood | "auto"; genre: string; tone: CaptionTone; }
export interface PhotoSignals {
  dominantColors: string[]; brightness: number; warmth: number; saturation: number;
  contrast?: number; fileName?: string;
}
export interface Analysis { mood: Mood; scene: string; energy: number; tags: string[]; reason: string; palette: string[]; source?: "vision" | "colour"; }
export interface Song {
  title: string; artist: string; language: Exclude<Language, "any">;
  moods: Mood[]; energy: number; genre: string; reason: string; match: number;
  spotifyUrl: string; previewUrl?: string | null; image?: string | null;
}
export interface Caption { tone: Exclude<CaptionTone, "any">; text: string; }
export interface AnalyzeResponse { analysis: Analysis; songs: Song[]; captions: Caption[]; }
