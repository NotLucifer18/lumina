import { NextResponse } from "next/server";
import { analyzeSignals, captionsFor, rankSongs } from "@/lib/analyze";
import { spotifySongs } from "@/lib/spotify";
import { visionAnalysis } from "@/lib/vision";
import type { Analysis, PhotoSignals, Settings } from "@/lib/types";
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const signals: PhotoSignals = body?.signals ?? { dominantColors: [], brightness: .5, warmth: 0, saturation: .4 };
  const settings: Settings = { language: "any", mood: "auto", genre: "any", tone: "any", ...(body?.settings ?? {}), ...(body?.language ? { language: body.language } : {}) };
  // Real vision when a photo is sent and a free key is configured;
  // a cached vision analysis can be resent so settings changes don't re-call it.
  let analysis: Analysis | null = null;
  if (typeof body?.image === "string") analysis = await visionAnalysis(body.image, signals);
  if (!analysis && body?.analysis?.source === "vision" && body.analysis.mood) analysis = body.analysis;
  if (!analysis) analysis = analyzeSignals(signals, settings.mood);
  else if (settings.mood !== "auto") analysis = { ...analysis, mood: settings.mood };
  const live = settings.genre === "any" ? await spotifySongs(analysis, settings.language).catch(() => []) : [];
  return NextResponse.json({ analysis, songs: live.length ? live : rankSongs(analysis, settings), captions: captionsFor(analysis.mood, settings.tone), settings });
}
