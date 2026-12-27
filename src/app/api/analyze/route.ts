import { NextResponse } from "next/server";
import { analyzeSignals, captionsFor, rankSongs } from "@/lib/analyze";
import { spotifySongs } from "@/lib/spotify";
import type { PhotoSignals, Settings } from "@/lib/types";
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const signals: PhotoSignals = body?.signals ?? { dominantColors: [], brightness: .5, warmth: 0, saturation: .4 };
  const settings: Settings = { language: "any", mood: "auto", genre: "any", tone: "any", ...(body?.settings ?? {}), ...(body?.language ? { language: body.language } : {}) };
  const analysis = analyzeSignals(signals, settings.mood);
  const live = settings.genre === "any" ? await spotifySongs(analysis, settings.language).catch(() => []) : [];
  return NextResponse.json({ analysis, songs: live.length ? live : rankSongs(analysis, settings), captions: captionsFor(analysis.mood, settings.tone), settings });
}
