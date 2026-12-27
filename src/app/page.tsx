"use client";
import { useRef, useState } from "react";
import type { AnalyzeResponse, Language, PhotoSignals } from "@/lib/types";

function signalsFromImage(img: HTMLImageElement): PhotoSignals {
  const c = document.createElement("canvas");
  const W = 64, H = 64;
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  let r = 0, g = 0, b = 0, bright = 0, sat = 0, n = 0;
  const buckets = new Map<string, number>();
  for (let i = 0; i < d.length; i += 16) {
    const R = d[i], G = d[i + 1], B = d[i + 2];
    r += R; g += G; b += B; n++;
    bright += (R + G + B) / 3 / 255;
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
    sat += mx === 0 ? 0 : (mx - mn) / mx;
    const key = `rgb(${R >> 5 << 5},${G >> 5 << 5},${B >> 5 << 5})`;
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  const dominantColors = [...buckets.entries()].sort((a, b2) => b2[1] - a[1]).slice(0, 5).map(([k]) => k);
  return {
    dominantColors,
    brightness: bright / n,
    warmth: (r / n - b / n) / 255,
    saturation: sat / n,
  };
}

const SAMPLES: { name: string; signals: PhotoSignals; gradient: string }[] = [
  { name: "Sunset", gradient: "linear-gradient(160deg,#ff9a56,#ff5e7a,#6a4cff)", signals: { dominantColors: ["#ff9a56", "#ff5e7a"], brightness: 0.58, warmth: 0.55, saturation: 0.6 } },
  { name: "City night", gradient: "linear-gradient(160deg,#0f2027,#203a43,#2c5364)", signals: { dominantColors: ["#203a43"], brightness: 0.22, warmth: -0.15, saturation: 0.35 } },
  { name: "Beach day", gradient: "linear-gradient(160deg,#56ccf2,#2f80ed,#f2d492)", signals: { dominantColors: ["#56ccf2", "#f2d492"], brightness: 0.72, warmth: 0.05, saturation: 0.65 } },
];

export default function Home() {
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [language, setLanguage] = useState<Language>("any");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function analyze(signals: PhotoSignals) {
    setLoading(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signals, language }),
      });
      setResult(await res.json());
    } finally { setLoading(false); }
  }

  function onFile(file: File) {
    const url = URL.createObjectURL(file);
    setPreview(url);
    const img = new Image();
    img.onload = () => analyze({ ...signalsFromImage(img), fileName: file.name });
    img.src = url;
  }

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <header className="text-center">
        <h1 className="bg-gradient-to-r from-rose-500 via-purple-500 to-indigo-500 bg-clip-text text-6xl font-extrabold tracking-tight text-transparent">✨ Lumina</h1>
        <p className="mt-3 text-lg text-purple-700">Your photo already knows its song. Lumina finds it.</p>
        <p className="mt-1 text-sm text-purple-500/80">Upload a photo → mood tags → perfect song + caption for your story / reel.</p>
      </header>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
        {(["any", "english", "hindi", "tamil"] as Language[]).map((l) => (
          <button key={l} onClick={() => setLanguage(l)}
            className={`rounded-full px-4 py-1.5 text-sm capitalize ${language === l ? "bg-purple-500 text-white shadow-md shadow-purple-300" : "bg-white/70 text-purple-700 shadow-sm"}`}>{l}</button>
        ))}
      </div>

      <button onClick={() => input.current?.click()}
        className="mt-6 w-full rounded-3xl border-2 border-dashed border-purple-300 bg-white/60 shadow-lg shadow-purple-100 px-6 py-10 text-center hover:bg-white/90">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Your photo" className="mx-auto max-h-80 rounded-2xl object-contain" />
        ) : (<><span className="text-4xl">📸</span><p className="mt-2 font-medium">Tap to upload a photo</p>
          <p className="text-sm text-purple-500/80">Sunset, selfie, café, trip — anything you would post.</p></>)}
      </button>
      <input ref={input} type="file" accept="image/*" className="hidden"
        onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />

      <div className="mt-4 flex justify-center gap-3">
        {SAMPLES.map((s) => (
          <button key={s.name} onClick={() => { setPreview(null); analyze(s.signals); }}
            className="rounded-2xl px-4 py-3 text-sm font-medium text-white shadow" style={{ background: s.gradient }}>
            Try: {s.name}</button>
        ))}
      </div>

      {loading && <p className="mt-8 text-center text-purple-700">Reading your photo…</p>}

      {result && !loading && (
        <section className="mt-10 space-y-8">
          <div className="rounded-3xl bg-white/70 p-5 shadow-lg shadow-purple-100 backdrop-blur">
            <h2 className="text-sm uppercase tracking-widest text-purple-500">Vibe detected</h2>
            <p className="mt-2 text-2xl font-semibold capitalize">{result.analysis.mood} · {result.analysis.scene}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {result.analysis.tags.map((t) => <span key={t} className="rounded-full bg-purple-100 text-purple-700 px-3 py-1 text-sm">{t}</span>)}
            </div>
            <p className="mt-3 text-sm text-purple-700/80">{result.analysis.reason}</p>
          </div>

          {result.songs[0] && result.captions[0] && (
            <div className="mx-auto w-64 overflow-hidden rounded-[2rem] shadow-2xl shadow-purple-300">
              <div className="relative flex aspect-[9/16] flex-col justify-between p-5 text-white"
                style={{ background: preview ? undefined : "linear-gradient(165deg,#ff9a56,#ff5e7a,#6a4cff)" }}>
                {preview && <img src={preview} alt="" className="absolute inset-0 -z-0 h-full w-full object-cover" />}
                <p className="relative text-xs uppercase tracking-widest opacity-90">✨ Lumina story draft</p>
                <div className="relative">
                  <p className="text-lg font-semibold leading-snug">{result.captions[0].text}</p>
                  <p className="mt-3 rounded-full bg-black/35 px-3 py-1.5 text-sm">🎵 {result.songs[0].title} — {result.songs[0].artist}</p>
                </div>
              </div>
            </div>
          )}

          <div>
            <h2 className="text-xl font-semibold">🎵 Songs for this photo</h2>
            <ul className="mt-3 space-y-3">
              {result.songs.map((song) => (
                <li key={song.title + song.artist} className="flex items-center justify-between gap-4 rounded-2xl bg-white/70 p-4 shadow-md shadow-purple-100">
                  <div>
                    <p className="font-medium">{song.title} <span className="text-purple-500">— {song.artist}</span></p>
                    <p className="text-sm text-purple-700/70">{song.reason}</p>
                    {song.previewUrl && <audio controls src={song.previewUrl} className="mt-2 h-8" />}
                  </div>
                  <a href={song.spotifyUrl} target="_blank" rel="noreferrer"
                    className="shrink-0 rounded-full bg-green-500 px-4 py-2 text-sm font-semibold text-black">Spotify</a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xl font-semibold">✍️ Captions</h2>
            <ul className="mt-3 space-y-3">
              {result.captions.map((cap) => (
                <li key={cap.text} className="flex items-center justify-between gap-4 rounded-2xl bg-white/70 p-4 shadow-md shadow-purple-100">
                  <p><span className="mr-2 rounded-full bg-purple-100 text-purple-700 px-2 py-0.5 text-xs capitalize">{cap.tone}</span>{cap.text}</p>
                  <button className="shrink-0 rounded-full bg-purple-100 text-purple-700 px-3 py-1.5 text-sm"
                    onClick={() => { navigator.clipboard.writeText(cap.text); setCopied(cap.text); }}>
                    {copied === cap.text ? "Copied ✓" : "Copy"}</button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
      <footer className="mt-14 text-center text-xs text-purple-400/80">Lumina · HackSprint 3.0 · Open Innovation · Morningstar</footer>
    </main>
  );
}
