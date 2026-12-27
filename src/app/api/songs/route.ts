import { NextResponse } from "next/server";
import { CATALOG } from "@/lib/catalog";
export async function GET() {
  return NextResponse.json({ count: CATALOG.length, songs: CATALOG,
    spotifyConfigured: Boolean(process.env.SPOTIFY_CLIENT_ID) });
}
