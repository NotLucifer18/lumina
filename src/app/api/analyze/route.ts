import { NextResponse } from "next/server";
import { analyzeSignals, captionsFor, rankSongs } from "@/lib/analyze";
import { spotifySongs } from "@/lib/spotify";
import type { Language, PhotoSignals } from "@/lib/types";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const signals: PhotoSignals = body?.signals ?? {
    dominantColors: [], brightness: 0.5, warmth: 0, saturation: 0.4 };
  const language: Language = body?.language ?? "any";
  const analysis = analyzeSignals(signals);
  const live = await spotifySongs(analysis, language).catch(() => []);
  const songs = live.length ? live : rankSongs(analysis, language);
  return NextResponse.json({ analysis, songs, captions: captionsFor(analysis.mood) });
}
