"use client";
import { useEffect, useRef, useState } from "react";
import type { Analysis, AnalyzeResponse, PhotoSignals, Settings } from "@/lib/types";
import { AESTHETICS, GENRES } from "@/lib/catalog";
import { localVisionAnalysis, preloadLocalVision } from "@/lib/localVision";

function signalsFromImage(img: HTMLImageElement): PhotoSignals {
  const c = document.createElement("canvas"); c.width = c.height = 96;
  const ctx = c.getContext("2d")!;
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 96, 96);
  const d = ctx.getImageData(0, 0, 96, 96).data;
  let r = 0, g = 0, b = 0, bright = 0, sat = 0, n = 0;
  const lum: number[] = []; const buckets = new Map<string, number>();
  for (let i = 0; i < d.length; i += 16) {
    const R = d[i], G = d[i + 1], B = d[i + 2]; r += R; g += G; b += B; n++;
    const l = (R + G + B) / 3 / 255; bright += l; lum.push(l);
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B); sat += mx ? (mx - mn) / mx : 0;
    const hex = "#" + [R, G, B].map(v => (v >> 4 << 4).toString(16).padStart(2, "0")).join("");
    buckets.set(hex, (buckets.get(hex) ?? 0) + 1);
  }
  const mean = bright / n;
  const contrast = Math.min(1, Math.sqrt(lum.reduce((a, x) => a + (x - mean) ** 2, 0) / lum.length) * 3);
  return {
    dominantColors: [...buckets].sort((a, b2) => b2[1] - a[1]).slice(0, 5).map(([k]) => k),
    brightness: mean, warmth: (r / n - b / n) / 255, saturation: sat / n, contrast,
  };
}

/** Downscaled copy for the vision model — keeps requests small and fast. */
function visionCopy(img: HTMLImageElement): string {
  const scale = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.72);
}

const SAMPLES = [
  { name: "Golden hour", color: "#c96f4a", signals: { dominantColors: ["#f6c177", "#e88ca0", "#7c6aae"], brightness: .58, warmth: .55, saturation: .6, contrast: .45 } },
  { name: "City night", color: "#274156", signals: { dominantColors: ["#16202b", "#274156", "#c9a86a"], brightness: .22, warmth: -.12, saturation: .38, contrast: .6 } },
  { name: "Beach day", color: "#5aa7c7", signals: { dominantColors: ["#9fd8e8", "#f2d492", "#ffffff"], brightness: .74, warmth: .04, saturation: .55, contrast: .35 } },
];
const MOODS = ["auto","calm","joyful","melancholic","energetic","romantic","dreamy","nostalgic","confident"];
const LANGS = ["any","english","hindi","tamil","telugu","malayalam","kannada","punjabi","bengali","marathi","urdu","korean","japanese","spanish","french","arabic","russian","portuguese","italian","german","chinese","instrumental"];
const TONES = ["any", "minimal", "poetic", "playful"];

function Group({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <div className="min-w-0">
      <p className="label">{label}</p>
      <div className="chip-row mt-2 flex max-w-full gap-1 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        {options.map(o => (
          <button key={o} onClick={() => onChange(o)}
            className={`min-h-11 shrink-0 whitespace-nowrap px-2.5 py-2 text-[15px] capitalize transition sm:min-h-0 sm:px-1 ${value === o
              ? "font-semibold text-stone-900 underline decoration-[#b4552d] decoration-2 underline-offset-4"
              : "text-stone-500 hover:text-stone-900"}`}>{o}</button>
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  const [preview, setPreview] = useState<string | null>(null);
  const [sampleColor, setSampleColor] = useState(SAMPLES[0].color);
  const [signals, setSignals] = useState<PhotoSignals | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [vision, setVision] = useState<Analysis | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [settings, setSettings] = useState<Settings>({ language:"any",mood:"auto",genre:"any",tone:"any",discovery:"mixed",era:"any",aesthetic:"any",energy:"any",count:8 });
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState("");
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState(0);
  const [mode, setMode] = useState<"local" | "cloud">("local");
  const [modelPct, setModelPct] = useState<number | null>(null);
  const [seed, setSeed] = useState(0);
  const seenRef = useRef<string[]>([]);
  useEffect(() => { try { seenRef.current = JSON.parse(localStorage.getItem("lumina-seen") ?? "[]"); } catch {} }, []);

  useEffect(() => { const t = setTimeout(() => preloadLocalVision().catch(() => {}), 1200); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (!signals) { setResult(null); return; }
    let live = true; setLoading(true);
    fetch("/api/analyze", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ signals, settings: { ...settings, seed, exclude: seenRef.current }, image: mode === "cloud" ? image : null, analysis: vision }),
    })
      .then(r => r.json())
      .then(j => {
        if (!live) return;
        setResult(j); setPicked(0);
        if (Array.isArray(j.songs)) {
          const clean = (v: string) => v.toLowerCase()
            .replace(/\b(remaster(ed)?|sped up|slowed|reverb|live|acoustic|version|edit|mix)\b/g, " ")
            .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
          const keys = j.songs.map((x: { title: string; artist: string }) =>
            `${clean(x.title)}|${clean(x.artist.split(/,|&| feat\.? | ft\.? /i)[0])}`);
          seenRef.current = [...keys, ...seenRef.current.filter(k => !keys.includes(k))].slice(0, 48);
          try { localStorage.setItem("lumina-seen", JSON.stringify(seenRef.current)); } catch {}
        }
        if (j.analysis?.source === "vision") setVision(prev => prev?.mood === j.analysis.mood && prev?.scene === j.analysis.scene ? prev : j.analysis);
        if (image) setImage(null); // photo sent once; settings reuse the reading
      })
      .finally(() => live && setLoading(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signals, settings, vision, seed]);

  function onFile(file: File) {
    const url = URL.createObjectURL(file); setPreview(url); setVision(null); setSeed(s => s + 1);
    const img = new Image();
    img.onload = async () => {
      const sig = { ...signalsFromImage(img), fileName: file.name };
      const copy = visionCopy(img);
      setImage(copy); setSignals(sig);
      if (mode === "local") {
        setLoading(true); setModelPct(0);
        try { setVision(await localVisionAnalysis(copy, sig, setModelPct)); }
        catch { setVision(null); }
        setModelPct(null); setLoading(false);
      }
    };
    img.src = url;
  }

  const song = result?.songs[picked] ?? result?.songs[0];
  const caption = result?.captions[0];
  const a = result?.analysis;

  return (
    <main className="page-shell mx-auto w-full min-w-0 max-w-5xl px-4 pb-14 pt-6 sm:px-10 sm:pb-20 sm:pt-10">
      <nav className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-stone-900 pb-4">
        <span className="serif text-[26px] font-semibold tracking-tight sm:text-[28px]">Lumina</span>
        <span className="text-[13px] text-stone-500 sm:text-sm">A Morningstar project</span>
      </nav>

      <div className="fade-up mt-5 flex flex-col gap-4 border border-stone-300 bg-[#fffdf8] px-4 py-4 sm:mt-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
        <p className="min-w-0 max-w-md text-[15px] leading-relaxed text-stone-700">
          <strong className="font-semibold text-stone-900">Private by default.</strong>{" "}
          {mode === "local"
            ? "On device: the AI runs in your browser. Your photo never leaves your phone. First use downloads the model once."
            : "Cloud: a small copy of your photo is sent once to a bigger AI that reads it better. It is not stored or shown to anyone. Pick On device if you want zero upload."}
        </p>
        <div className="flex w-full items-center gap-1 border border-stone-900 p-1 sm:w-auto" role="group" aria-label="Where the photo is read">
          {(["local", "cloud"] as const).map(m => (
            <button key={m} onClick={() => setMode(m)}
              className={`min-h-11 flex-1 px-4 py-2 text-sm font-semibold capitalize transition-all duration-300 sm:flex-none ${mode === m ? "bg-stone-900 text-white" : "text-stone-600 hover:text-stone-900"}`}>
              {m === "local" ? "On device" : "Cloud"}
            </button>
          ))}
        </div>
      </div>
      {modelPct !== null && (
        <p className="mt-3 text-sm text-stone-500">Loading the on-device model, once only — {modelPct}%</p>
      )}

      <header className="fade-up max-w-2xl pt-10 sm:pt-14">
        <h1 className="serif text-[clamp(2rem,10.5vw,2.625rem)] leading-[1.08] tracking-tight sm:text-[64px]">
          Your photo already<br />knows its song.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-stone-600 sm:mt-6 sm:text-lg">
          Add a photo. Lumina looks at it — the place, the light, the feeling —
          and finds the song and caption that belong with it.
        </p>
      </header>

      <div className="fade-up mt-8 flex w-full min-w-0 flex-col gap-10 sm:mt-14 sm:gap-12 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
        <section className="order-1 w-full min-w-0">
          <div onClick={() => input.current?.click()}
            onDragOver={e => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}
            className={`cursor-pointer border transition ${drag ? "border-[#b4552d]" : "border-stone-300 hover:border-stone-500"}`}>
            {preview
              ? <img src={preview} alt="Your photo" className="max-h-[70dvh] w-full object-cover sm:max-h-[460px]" />
              : <div className="px-5 py-14 text-center sm:px-8 sm:py-20">
                  <p className="serif text-[28px] sm:text-3xl">Add your photo</p>
                  <p className="mt-3 text-[15px] text-stone-500">Tap or drop an image here.</p>
                </div>}
          </div>
          <input ref={input} type="file" accept="image/*" className="hidden"
            onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} />

          <p className="mt-5 text-[15px] text-stone-500">
            No photo handy? Try{" "}
            {SAMPLES.map((s, i) => (
              <span key={s.name}>
                {i > 0 && ", "}
                <button onClick={() => { setPreview(null); setVision(null); setSampleColor(s.color); setSignals(s.signals); }}
                  className="inline-block min-h-11 py-2.5 font-medium text-stone-800 underline decoration-stone-300 underline-offset-4 hover:decoration-[#b4552d] sm:min-h-0 sm:py-0">
                  {s.name.toLowerCase()}
                </button>
              </span>
            ))}.
          </p>

          {a && (
            <div className="mt-12 border-t border-stone-300 pt-8">
              <p className="label">{a.source === "vision" ? (mode === "local" ? "What Lumina sees — on your device" : "What Lumina sees") : "The reading"}{loading && " — reading…"}</p>
              <p className="serif mt-3 break-words text-[32px] capitalize leading-tight sm:text-4xl">
                {a.mood}<span className="text-stone-400">, </span>
                <span className="text-stone-600">{a.scene}</span>
              </p>
              {a.reason && <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-stone-600">{a.reason}</p>}
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
                <span className="flex">
                  {a.palette.map(c => <span key={c} title={c} className="h-6 w-6 border border-black/10" style={{ background: c }} />)}
                </span>
                <span className="min-w-0 break-words text-[15px] text-stone-500">{a.tags.join(" · ")}</span>
              </div>
              <p className="mt-4 text-sm text-stone-500">Energy {Math.round(a.energy * 100)}/100{a.emotion ? ` · ${a.emotion}` : ""}{a.aesthetic ? ` · ${a.aesthetic}` : ""}{a.light ? ` · ${a.light}` : ""}</p>
            </div>
          )}

        </section>

        <div className="order-3 w-full min-w-0 border-t border-stone-300 pt-8 lg:col-start-1">
            <h2 className="serif text-2xl">Settings</h2>
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-7">
              <Group label="Language" value={settings.language} options={LANGS} onChange={v => setSettings({ ...settings, language: v as Settings["language"] })} />
              <Group label="Mood" value={settings.mood} options={MOODS} onChange={v => setSettings({ ...settings, mood: v as Settings["mood"] })} />
              <Group label="Genre" value={settings.genre} options={GENRES} onChange={v => setSettings({ ...settings, genre: v })} />
              <Group label="Caption tone" value={settings.tone} options={TONES} onChange={v => setSettings({ ...settings, tone: v as Settings["tone"] })} />
              <Group label="Discovery" value={settings.discovery} options={["mixed","hidden","underrated","known","any"]} onChange={v => setSettings({ ...settings, discovery: v as Settings["discovery"] })} />
              <Group label="Era" value={settings.era} options={["any","classic","2000s","2010s","recent"]} onChange={v => setSettings({ ...settings, era: v as Settings["era"] })} />
              <Group label="Aesthetic" value={settings.aesthetic} options={AESTHETICS} onChange={v => setSettings({ ...settings, aesthetic: v })} />
              <Group label="Energy" value={settings.energy} options={["any","low","medium","high"]} onChange={v => setSettings({ ...settings, energy: v as Settings["energy"] })} />
              <Group label="How many songs" value={String(settings.count)} options={["5","8","12"]} onChange={v => setSettings({ ...settings, count: Number(v) })} />
            </div>
        </div>

        <aside className="order-2 w-full min-w-0 lg:sticky lg:top-8 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-start">
          <div className="relative mx-auto w-full max-w-[min(72vw,260px)] sm:max-w-[320px]">
            <div className="relative flex aspect-[9/16] flex-col justify-between p-5 text-white sm:p-6" style={{ background: sampleColor }}>
              {preview && <img src={preview} alt="" className="absolute inset-0 h-full w-full object-cover" />}
              <p className="relative text-sm font-semibold tracking-wide">Lumina</p>
              <div className="relative bg-black/45 p-4">
                <p className="serif break-words text-xl leading-snug sm:text-2xl">{caption?.text ?? "Your story draft"}</p>
                {song && (
                  <a href={song.spotifyUrl} target="_blank" rel="noreferrer" className="mt-3 block border-t border-white/30 pt-3">
                    <span className="block break-words font-semibold">{song.title}</span>
                    <span className="block break-words text-sm text-white/80">{song.artist}</span>
                  </a>
                )}
              </div>
            </div>
            <p className="mt-3 text-center text-sm text-stone-500">Story draft</p>
          </div>

          <section className="mt-12">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-stone-900 pb-3">
              <h2 className="serif min-w-0 text-2xl">Songs for this photo</h2>
              {result && <button onClick={() => setSeed(s => s + 1)} disabled={loading}
                className="min-h-11 shrink-0 px-2 text-sm font-semibold text-stone-700 underline decoration-[#b4552d] decoration-2 underline-offset-4 disabled:opacity-40 sm:min-h-0">
                Different ones</button>}
            </div>
            {loading && <div className="space-y-3 py-5" aria-label="Finding songs">{[0,1,2].map(i => <div key={i} className="skeleton h-14 w-full" />)}</div>}{!result && <p className="py-6 text-[15px] leading-relaxed text-stone-500">Add a photo first — songs appear here after Lumina reads it. Nothing is picked before you choose.</p>}
            <ol>
              {result?.songs.map((s, i) => (
                <li key={s.title + s.artist} className="rise border-b border-stone-200" style={{ animationDelay: `${i * 45}ms` }}>
                  <button onClick={() => setPicked(i)} className="flex w-full min-w-0 items-baseline gap-3 py-4 text-left sm:gap-4">
                    {s.image
                      ? <img src={s.image} alt="" loading="lazy" className="h-11 w-11 shrink-0 object-cover" />
                      : <span className={`serif w-11 shrink-0 text-center text-lg ${i === picked ? "text-[#b4552d]" : "text-stone-400"}`}>{i + 1}</span>}
                    <span className="min-w-0 flex-1">
                      <span className={`block break-words text-[17px] leading-snug ${i === picked ? "font-semibold" : ""}`}>{s.title}</span>
                      <span className="block break-words text-sm leading-snug text-stone-500">{s.artist} · {s.genre} · {s.language} · {s.year}{s.fame < 0.45 ? " · hidden gem" : s.live ? " · live catalogue" : ""}</span><span className="mt-1 block text-[13px] leading-snug text-stone-500">{s.reason}</span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-stone-700">{s.match}%</span>
                  </button>
                </li>
              ))}
            </ol>
            {song?.previewUrl && <audio key={song.previewUrl} controls preload="none" src={song.previewUrl} className="mt-5 w-full" />}
            {song && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <a href={song.spotifyUrl} target="_blank" rel="noreferrer" className="bg-stone-900 py-3.5 text-center font-semibold text-white transition hover:bg-[#b4552d]">Spotify</a>
                <a href={song.appleUrl ?? song.spotifyUrl} target="_blank" rel="noreferrer" className="border border-stone-900 py-3.5 text-center font-semibold transition hover:bg-stone-100">Apple Music</a>
              </div>
            )}
          </section>

          <section className="mt-12">
            <h2 className="serif border-b border-stone-900 pb-3 text-2xl">Captions</h2>{!result && <p className="py-6 text-[15px] text-stone-500">Captions come with your photo.</p>}
            <ul>
              {result?.captions.map(c => (
                <li key={c.text} className="flex items-baseline justify-between gap-3 border-b border-stone-200 py-4 sm:gap-4">
                  <span className="min-w-0">
                    <span className="label block">{c.tone}</span>
                    <span className="serif mt-1 block break-words text-lg leading-snug">{c.text}</span>
                  </span>
                  <button onClick={() => { navigator.clipboard.writeText(c.text); setCopied(c.text); }}
                    className="min-h-11 shrink-0 px-1 text-sm font-medium text-stone-600 underline decoration-stone-300 underline-offset-4 hover:text-stone-900 sm:min-h-0">
                    {copied === c.text ? "Copied" : "Copy"}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      <footer className="mt-16 flex flex-col gap-2 border-t border-stone-300 pt-6 text-sm text-stone-500 sm:mt-20 sm:flex-row sm:flex-wrap sm:justify-between sm:gap-3">
        <span>Lumina — a Morningstar project</span>
        <span>{mode === "local" ? "On-device mode: your photo never leaves this browser." : "Cloud mode: a small copy is read once and not stored."}</span>
      </footer>
    </main>
  );
}
