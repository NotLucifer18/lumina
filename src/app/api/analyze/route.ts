import { NextResponse } from "next/server";
import { analyzeSignals, captionsFor, rankSongs } from "@/lib/analyze";
import { CATALOG } from "@/lib/catalog";
import { liveSongs } from "@/lib/live";
import { spotifySongs } from "@/lib/spotify";
import { visionAnalysis } from "@/lib/vision";
import { AESTHETICS, GENRES, LANGS, MOODS, TONES } from "@/lib/options";
import type { Analysis, PhotoSignals, Settings } from "@/lib/types";

const num = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
const oneOf = (v: unknown, allowed: string[], fallback: string) =>
  typeof v === "string" && allowed.includes(v) ? v : fallback;

function cleanSignals(raw: unknown): PhotoSignals {
  const s = (raw ?? {}) as Record<string, unknown>;
  return {
    dominantColors: Array.isArray(s.dominantColors)
      ? s.dominantColors.filter((c): c is string => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 5)
      : [],
    brightness: num(s.brightness, 0, 1, 0.5),
    warmth: num(s.warmth, -1, 1, 0),
    saturation: num(s.saturation, 0, 1, 0.4),
    contrast: num(s.contrast, 0, 1, 0.4),
  };
}

function cleanSettings(raw: unknown): Settings {
  const s = (raw ?? {}) as Record<string, unknown>;
  return {
    language: oneOf(s.language, LANGS, "any") as Settings["language"],
    mood: oneOf(s.mood, MOODS, "auto") as Settings["mood"],
    genre: oneOf(s.genre, GENRES, "any"),
    tone: oneOf(s.tone, TONES, "any") as Settings["tone"],
    discovery: oneOf(s.discovery, ["mixed", "hidden", "underrated", "known", "any"], "mixed") as Settings["discovery"],
    era: oneOf(s.era, ["any", "classic", "2000s", "2010s", "recent"], "any") as Settings["era"],
    aesthetic: oneOf(s.aesthetic, AESTHETICS, "any"),
    energy: oneOf(s.energy, ["any", "low", "medium", "high"], "any") as Settings["energy"],
    count: [5, 8, 12].includes(s.count as number) ? (s.count as number) : 8,
    seed: Math.trunc(num(s.seed, 0, 1_000_000, 0)),
    exclude: Array.isArray(s.exclude)
      ? s.exclude.filter((x): x is string => typeof x === "string" && x.length < 200).slice(0, 80)
      : [],
  };
}

/** A client-supplied on-device reading is re-validated field by field
 * before it can steer ranking. */
function cleanAnalysis(raw: unknown, signals: PhotoSignals): Analysis | null {
  const a = raw as Record<string, unknown> | null;
  if (!a || a.source !== "vision" || !MOODS.slice(1).includes(a.mood as string)) return null;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  return {
    mood: a.mood as Analysis["mood"],
    undertone: MOODS.slice(1).includes(a.undertone as string) ? (a.undertone as Analysis["undertone"]) : undefined,
    scene: str(a.scene, 60) || "this moment",
    sceneKey: str(a.sceneKey, 30),
    aesthetic: oneOf(a.aesthetic, AESTHETICS, "soft"),
    light: str(a.light, 40),
    subject: str(a.subject, 40),
    emotion: str(a.emotion, 80),
    eraFeel: ["classic", "2000s", "2010s", "recent"].includes(a.eraFeel as string)
      ? (a.eraFeel as Analysis["eraFeel"]) : undefined,
    energy: num(a.energy, 0.05, 1, 0.5),
    confidence: typeof a.confidence === "number" ? num(a.confidence, 0, 1, 0.5) : undefined,
    tags: Array.isArray(a.tags) ? a.tags.filter((t): t is string => typeof t === "string").map(t => t.slice(0, 40)).slice(0, 6) : [],
    reason: str(a.reason, 320),
    palette: signals.dominantColors.slice(0, 5),
    source: "vision",
  };
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Send a photo reading as JSON." }, { status: 400 });
  }
  const signals = cleanSignals(body.signals);
  const settings = cleanSettings(body.settings);
  let analysis: Analysis | null = null;
  if (typeof body.image === "string" && body.image.length < 900_000) {
    analysis = await visionAnalysis(body.image, signals);
  }
  if (!analysis) analysis = cleanAnalysis(body.analysis, signals);
  if (!analysis) analysis = analyzeSignals(signals, settings.mood);
  else if (settings.mood !== "auto") analysis = { ...analysis, mood: settings.mood };
  const [live, spot] = await Promise.all([
    liveSongs(analysis, settings).catch(() => []),
    spotifySongs(analysis, settings).catch(() => []),
  ]);
  const pool = [...CATALOG, ...live, ...spot];
  return NextResponse.json(
    {
      analysis,
      songs: rankSongs(analysis, settings, pool),
      captions: captionsFor(analysis.mood, settings.tone, settings.seed ?? 0),
      catalogue: { curated: CATALOG.length, live: live.length + spot.length },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
