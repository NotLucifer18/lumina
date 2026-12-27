import { NextResponse } from "next/server";
import { analyzeSignals, captionsFor, rankSongs } from "@/lib/analyze";
import { CATALOG } from "@/lib/catalog";
import { liveSongs } from "@/lib/live";
import { spotifySongs } from "@/lib/spotify";
import { visionAnalysis } from "@/lib/vision";
import type { Analysis, PhotoSignals, Settings } from "@/lib/types";
const DEFAULTS: Settings = { language:"any",mood:"auto",genre:"any",tone:"any",discovery:"mixed",era:"any",aesthetic:"any",energy:"any",count:8 };
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const signals: PhotoSignals = body?.signals ?? { dominantColors: [], brightness: .5, warmth: 0, saturation: .4 };
  const settings: Settings = { ...DEFAULTS, ...(body?.settings ?? {}) };
  let analysis: Analysis | null = null;
  if (typeof body?.image === "string") analysis = await visionAnalysis(body.image, signals);
  if (!analysis && body?.analysis?.source === "vision" && body.analysis.mood) analysis = body.analysis;
  if (!analysis) analysis = analyzeSignals(signals, settings.mood);
  else if (settings.mood !== "auto") analysis = { ...analysis, mood: settings.mood };
  const [live, spot] = await Promise.all([
    liveSongs(analysis, settings).catch(() => []),
    spotifySongs(analysis, settings).catch(() => []),
  ]);
  const pool = [...CATALOG, ...live, ...spot];
  return NextResponse.json({ analysis, songs: rankSongs(analysis, settings, pool),
    captions: captionsFor(analysis.mood, settings.tone, settings.seed ?? 0), settings,
    catalogue: { curated: CATALOG.length, live: live.length + spot.length } });
}
