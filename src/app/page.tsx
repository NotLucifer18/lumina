"use client";
/* eslint-disable @next/next/no-img-element -- previews are local blobs and artwork is remote thumbs; next/image cannot optimise either */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Analysis, AnalyzeResponse, PhotoSignals, Settings, Song } from "@/lib/types";
import { AESTHETICS, GENRES, LANGS, MOODS, TONES } from "@/lib/options";
import { localVisionAnalysis, preloadLocalVision } from "@/lib/localVision";

type Source = CanvasImageSource & { width: number; height: number };

function signalsFromSource(src: Source): PhotoSignals {
  const c = document.createElement("canvas"); c.width = c.height = 96;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const side = Math.min(src.width, src.height);
  ctx.drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, 96, 96);
  const d = ctx.getImageData(0, 0, 96, 96).data;
  let r = 0, b = 0, bright = 0, sat = 0, n = 0;
  const lum: number[] = []; const buckets = new Map<string, number>();
  for (let i = 0; i < d.length; i += 16) {
    const R = d[i], G = d[i + 1], B = d[i + 2]; r += R; b += B; n++;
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

/** Copies for the vision model. CLIP centre-crops to a square, which used
 * to cut faces/subjects at the edge of portrait photos out of the reading.
 * View 1 letterboxes the whole photo into a square (nothing cropped);
 * view 2 is the centre crop at full detail. The model averages both. */
function visionViews(src: Source): string[] {
  const S = 512;
  const letter = document.createElement("canvas"); letter.width = letter.height = S;
  const lctx = letter.getContext("2d")!;
  lctx.fillStyle = "#808080"; lctx.fillRect(0, 0, S, S);
  const scale = Math.min(S / src.width, S / src.height);
  const w = Math.round(src.width * scale), h = Math.round(src.height * scale);
  lctx.drawImage(src, (S - w) / 2, (S - h) / 2, w, h);
  const crop = document.createElement("canvas"); crop.width = crop.height = S;
  const side = Math.min(src.width, src.height);
  crop.getContext("2d")!.drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, S, S);
  return [letter.toDataURL("image/jpeg", 0.8), crop.toDataURL("image/jpeg", 0.8)];
}

/** Preview at story size, not full camera resolution — kinder to Android. */
function previewBlob(src: Source): Promise<Blob | null> {
  const scale = Math.min(1, 1200 / Math.max(src.width, src.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(src.width * scale));
  c.height = Math.max(1, Math.round(src.height * scale));
  c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, "image/jpeg", 0.85));
}

const SAMPLES = [
  { name: "Golden hour", color: "#c96f4a", signals: { dominantColors: ["#f6c177", "#e88ca0", "#7c6aae"], brightness: .58, warmth: .55, saturation: .6, contrast: .45 } },
  { name: "City night", color: "#274156", signals: { dominantColors: ["#16202b", "#274156", "#c9a86a"], brightness: .22, warmth: -.12, saturation: .38, contrast: .6 } },
  { name: "Beach day", color: "#5aa7c7", signals: { dominantColors: ["#9fd8e8", "#f2d492", "#ffffff"], brightness: .74, warmth: .04, saturation: .55, contrast: .35 } },
];
const DEFAULT_SETTINGS: Settings = { language: "any", mood: "auto", genre: "any", tone: "any", discovery: "mixed", era: "any", aesthetic: "any", energy: "any", count: 8 };
const songId = (s: Pick<Song, "title" | "artist">) => `${s.title.toLowerCase()}|${s.artist.toLowerCase()}`;

function Group({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <div className="min-w-0">
      <p className="label" id={`g-${label}`}>{label}</p>
      <div className="chip-row mt-2 flex max-w-full gap-1 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible" role="group" aria-labelledby={`g-${label}`}>
        {options.map(o => (
          <button key={o} onClick={() => onChange(o)} aria-pressed={value === o}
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
  const [vision, setVision] = useState<Analysis | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  const [drag, setDrag] = useState(false);
  const [picked, setPicked] = useState(0);
  const [captionIdx, setCaptionIdx] = useState(0);
  const [mode, setMode] = useState<"local" | "cloud">("local");
  const [modelPct, setModelPct] = useState<number | null>(null);
  const [seed, setSeed] = useState(0);
  const [retry, setRetry] = useState(0);
  const [sendImage, setSendImage] = useState(false);
  const [saved, setSaved] = useState<Song[]>([]);
  const [playing, setPlaying] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const seenRef = useRef<string[]>([]);
  const copyRef = useRef<string | null>(null); // small copy, memory only, for mode switches
  const viewsRef = useRef<string[] | null>(null); // letterbox + centre crop for on-device reading
  const previewUrlRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const hydrated = useRef(false);

  // Restore preferences, seen songs and saved songs (client-only storage,
  // so this must run after hydration rather than in initial state).
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- restoring client-only storage after hydration */
    try {
      seenRef.current = JSON.parse(localStorage.getItem("lumina-seen") ?? "[]");
      const s = JSON.parse(localStorage.getItem("lumina-settings") ?? "null");
      if (s) setSettings({ ...DEFAULT_SETTINGS, ...s });
      const m = localStorage.getItem("lumina-mode");
      if (m === "local" || m === "cloud") setMode(m);
      setSaved(JSON.parse(localStorage.getItem("lumina-saved") ?? "[]"));
    } catch { /* private mode etc. */ }
    /* eslint-enable react-hooks/set-state-in-effect */
    hydrated.current = true;
  }, []);
  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem("lumina-settings", JSON.stringify(settings));
      localStorage.setItem("lumina-mode", mode);
    } catch { /* ignore */ }
  }, [settings, mode]);

  // Preload the on-device model only on a connection that can afford ~90 MB.
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conn?.saveData || (conn?.effectiveType && !/4g/.test(conn.effectiveType))) return;
    const run = () => preloadLocalVision().catch(() => {});
    const t = setTimeout(run, 1500);
    return () => clearTimeout(t);
  }, []);

  const runLocalVision = useCallback(async (copy: string | string[], sig: PhotoSignals) => {
    setReading(true); setModelPct(0);
    try { setVision(await localVisionAnalysis(copy, sig, setModelPct)); }
    catch { setVision(null); /* colour reading still gives songs */ }
    setModelPct(null); setReading(false);
  }, []);

  // Songs: debounced, aborted when superseded, old list stays while refreshing.
  useEffect(() => {
    if (!signals || reading) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      fetch("/api/analyze", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: ctrl.signal,
        body: JSON.stringify({
          signals, settings: { ...settings, seed, exclude: seenRef.current },
          image: sendImage ? copyRef.current : null, analysis: vision,
        }),
      })
        .then(async r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
        .then(j => {
          setError(null); setResult(j);
          setPicked(p => (p < (j.songs?.length ?? 0) ? p : 0));
          setCaptionIdx(c => (c < (j.captions?.length ?? 0) ? c : 0));
          if (Array.isArray(j.songs)) {
            const clean = (v: string) => v.toLowerCase()
              .replace(/\b(remaster(ed)?|sped up|slowed|reverb|live|acoustic|version|edit|mix)\b/g, " ")
              .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
            const keys = j.songs.map((x: Song) => `${clean(x.title)}|${clean(x.artist.split(/,|&| feat\.? | ft\.? /i)[0])}`);
            seenRef.current = [...keys, ...seenRef.current.filter(k => !keys.includes(k))].slice(0, 48);
            try { localStorage.setItem("lumina-seen", JSON.stringify(seenRef.current)); } catch { /* ignore */ }
          }
          if (j.analysis?.source === "vision") setVision(prev => prev?.mood === j.analysis.mood && prev?.scene === j.analysis.scene ? prev : j.analysis);
          if (sendImage) setSendImage(false); // sent once; settings reuse the reading
        })
        .catch(e => { if ((e as Error).name !== "AbortError") setError("Lumina could not reach the song catalogue. Check your connection and try again."); })
        .finally(() => { if (!ctrl.signal.aborted) setLoading(false); });
    }, 220);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [signals, settings, vision, seed, retry, sendImage, reading]);

  async function onFile(file: File) {
    setError(null);
    if (/\.hei[cf]$/i.test(file.name) || /hei[cf]/.test(file.type)) {
      setError("That is an HEIC photo, which browsers cannot open yet. Export it as JPEG (Share → Save as JPEG) and add it again.");
      return;
    }
    if (file.type && !file.type.startsWith("image/")) { setError("That file is not an image. Add a photo — JPEG, PNG or WebP."); return; }
    if (file.size > 30 * 1024 * 1024) { setError("That photo is over 30 MB. A smaller export will read just as well."); return; }
    let src: Source;
    try {
      // imageOrientation honours EXIF rotation, so portrait phone photos
      // are not read sideways.
      src = await createImageBitmap(file, { imageOrientation: "from-image" }) as unknown as Source;
    } catch {
      try {
        src = await new Promise<Source>((res, rej) => {
          const img = new Image();
          img.onload = () => res(img as unknown as Source);
          img.onerror = rej;
          img.src = URL.createObjectURL(file);
        });
      } catch { setError("Lumina could not open that image. Try a JPEG or PNG export of it."); return; }
    }
    const blob = await previewBlob(src).catch(() => null);
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url = blob ? URL.createObjectURL(blob) : URL.createObjectURL(file);
    previewUrlRef.current = url; setPreview(url);
    const sig = { ...signalsFromSource(src), fileName: file.name };
    viewsRef.current = visionViews(src);
    copyRef.current = viewsRef.current[0];
    (src as ImageBitmap).close?.();
    setVision(null); setResult(null); setPicked(0); setCaptionIdx(0); setSeed(s => s + 1);
    setSignals(sig);
    if (mode === "local") void runLocalVision(viewsRef.current, sig);
    else setSendImage(true);
  }

  function switchMode(m: "local" | "cloud") {
    if (m === mode) return;
    setMode(m);
    // Re-read the same photo the new way, so the toggle actually does something.
    if (signals && copyRef.current) {
      setVision(null);
      if (m === "local") void runLocalVision(viewsRef.current ?? copyRef.current, signals);
      else setSendImage(true);
    }
  }

  function clearPhoto() {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null; copyRef.current = null; viewsRef.current = null;
    setPreview(null); setSignals(null); setVision(null); setResult(null); setError(null);
    audioRef.current?.pause(); setPlaying(null);
    if (input.current) input.current.value = "";
  }

  function togglePlay(s: Song) {
    const a = audioRef.current; if (!a || !s.previewUrl) return;
    if (playing === songId(s)) { a.pause(); setPlaying(null); return; }
    if (a.src !== s.previewUrl) a.src = s.previewUrl;
    a.play().then(() => setPlaying(songId(s))).catch(() => setError("That preview would not play. The Spotify / Apple Music links still work."));
  }

  function toggleSaved(s: Song) {
    setSaved(prev => {
      const next = prev.some(x => songId(x) === songId(s)) ? prev.filter(x => songId(x) !== songId(s)) : [s, ...prev].slice(0, 60);
      try { localStorage.setItem("lumina-saved", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }

  async function copyCaption(text: string) {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); ta.remove();
    }
    setCopied(text); setTimeout(() => setCopied(c => c === text ? "" : c), 1800);
  }

  /** Export the story draft as a real 1080×1920 image, shareable from the phone. */
  async function exportStory() {
    if (!song) return;
    setExporting(true);
    try {
      const W = 1080, H = 1920;
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const x = c.getContext("2d")!;
      x.fillStyle = sampleColor; x.fillRect(0, 0, W, H);
      if (preview) {
        const img = await new Promise<HTMLImageElement>((res, rej) => {
          const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = preview;
        });
        const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
        x.drawImage(img, (W - img.naturalWidth * scale) / 2, (H - img.naturalHeight * scale) / 2,
          img.naturalWidth * scale, img.naturalHeight * scale);
      }
      x.fillStyle = "rgba(0,0,0,.45)"; x.fillRect(0, H - 560, W, 560);
      x.fillStyle = "#fff"; x.font = "600 44px system-ui, sans-serif";
      x.fillText("Lumina", 72, 130);
      const wrap = (text: string, font: string, max: number) => {
        x.font = font; const words = text.split(" "); const lines: string[] = []; let line = "";
        for (const w of words) { if (x.measureText(`${line} ${w}`).width > max && line) { lines.push(line); line = w; } else line = line ? `${line} ${w}` : w; }
        if (line) lines.push(line); return lines;
      };
      let y = H - 440;
      for (const line of wrap(caption?.text ?? "", "64px Georgia, serif", W - 144)) { x.font = "64px Georgia, serif"; x.fillText(line, 72, y); y += 78; }
      x.strokeStyle = "rgba(255,255,255,.35)"; x.beginPath(); x.moveTo(72, y + 6); x.lineTo(W - 72, y + 6); x.stroke();
      x.font = "600 48px system-ui, sans-serif";
      for (const line of wrap(song.title, "600 48px system-ui, sans-serif", W - 144).slice(0, 2)) { x.fillText(line, 72, y + 84); y += 58; }
      x.font = "40px system-ui, sans-serif"; x.fillStyle = "rgba(255,255,255,.85)";
      x.fillText(song.artist, 72, y + 84);
      const blob = await new Promise<Blob | null>(res => c.toBlob(res, "image/png"));
      if (!blob) throw new Error("export failed");
      const file = new File([blob], "lumina-story.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Lumina story" });
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = "lumina-story.png"; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
    } catch { setError("The story image could not be made on this device. Screenshot the draft instead."); }
    setExporting(false);
  }

  const song = result?.songs[picked] ?? result?.songs[0];
  const caption = result?.captions[captionIdx] ?? result?.captions[0];
  const a = result?.analysis;
  const busy = reading || loading;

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
            <button key={m} onClick={() => switchMode(m)} aria-pressed={mode === m}
              className={`min-h-11 flex-1 px-4 py-2 text-sm font-semibold capitalize transition-all duration-300 sm:flex-none ${mode === m ? "bg-stone-900 text-white" : "text-stone-600 hover:text-stone-900"}`}>
              {m === "local" ? "On device" : "Cloud"}
            </button>
          ))}
        </div>
      </div>

      <div aria-live="polite">
        {reading && (
          <p className="mt-3 text-sm text-stone-500">
            Reading your photo on this device{modelPct !== null && modelPct < 100 ? ` — loading the model once, ${modelPct}%` : "…"}
          </p>
        )}
        {error && (
          <p className="mt-4 border border-[#b4552d] bg-[#fdf3ec] px-4 py-3 text-[15px] leading-relaxed text-stone-800">
            {error}{" "}
            {signals && <button onClick={() => setRetry(r => r + 1)} className="font-semibold underline decoration-[#b4552d] decoration-2 underline-offset-4">Try again</button>}
          </p>
        )}
      </div>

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
          <div role="button" tabIndex={0} aria-label={preview ? "Change photo" : "Add your photo"}
            onClick={() => input.current?.click()}
            onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.current?.click(); } }}
            onDragOver={e => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) void onFile(f); }}
            className={`cursor-pointer border transition ${drag ? "border-[#b4552d] bg-[#fdf3ec]" : "border-stone-300 hover:border-stone-500"}`}>
            {preview
              ? <img src={preview} alt="Your photo" className="max-h-[70dvh] w-full object-cover sm:max-h-[460px]" />
              : <div className="px-5 py-14 text-center sm:px-8 sm:py-20">
                  <p className="serif text-[28px] sm:text-3xl">Add your photo</p>
                  <p className="mt-3 text-[15px] text-stone-500">Tap, or drop an image here. JPEG, PNG or WebP.</p>
                </div>}
          </div>
          <input ref={input} type="file" accept="image/*" className="hidden" aria-label="Choose a photo"
            onChange={e => { const f = e.target.files?.[0]; if (f) void onFile(f); }} />
          {preview && (
            <p className="mt-3 flex gap-5 text-sm text-stone-500">
              <button onClick={() => input.current?.click()} className="min-h-11 py-2 font-medium text-stone-800 underline decoration-stone-300 underline-offset-4 hover:decoration-[#b4552d] sm:min-h-0 sm:py-0">Change photo</button>
              <button onClick={clearPhoto} className="min-h-11 py-2 font-medium text-stone-800 underline decoration-stone-300 underline-offset-4 hover:decoration-[#b4552d] sm:min-h-0 sm:py-0">Remove</button>
            </p>
          )}

          <p className="mt-5 text-[15px] text-stone-500">
            No photo handy? Try{" "}
            {SAMPLES.map((s, i) => (
              <span key={s.name}>
                {i > 0 && ", "}
                <button onClick={() => { clearPhoto(); setSampleColor(s.color); setSignals(s.signals); setSeed(x => x + 1); }}
                  className="inline-block min-h-11 py-2.5 font-medium text-stone-800 underline decoration-stone-300 underline-offset-4 hover:decoration-[#b4552d] sm:min-h-0 sm:py-0">
                  {s.name.toLowerCase()}
                </button>
              </span>
            ))}.
          </p>

          {a && (
            <div className="mt-12 border-t border-stone-300 pt-8">
              <p className="label">{a.source === "vision" ? (mode === "local" ? "What Lumina sees — on your device" : "What Lumina sees") : "The reading"}{busy && " — updating…"}</p>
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
              <p className="mt-4 text-sm text-stone-500">
                Energy {Math.round(a.energy * 100)}/100{a.emotion ? ` · ${a.emotion}` : ""}{a.aesthetic ? ` · ${a.aesthetic}` : ""}{a.light ? ` · ${a.light}` : ""}
                {typeof a.confidence === "number" ? ` · reading confidence ${Math.round(a.confidence * 100)}%` : ""}
              </p>
            </div>
          )}
        </section>

        <div className="order-3 w-full min-w-0 border-t border-stone-300 pt-8 lg:col-start-1">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="serif text-2xl">Settings</h2>
              <button onClick={() => setSettings(DEFAULT_SETTINGS)}
                className="min-h-11 px-1 text-sm font-medium text-stone-600 underline decoration-stone-300 underline-offset-4 hover:text-stone-900 sm:min-h-0">
                Reset</button>
            </div>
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
            <p className="mt-3 text-center text-sm text-stone-500">Story draft — tap a song or caption to change it</p>
            {song && (
              <button onClick={() => void exportStory()} disabled={exporting}
                className="mt-3 w-full border border-stone-900 py-3.5 font-semibold transition hover:bg-stone-900 hover:text-white disabled:opacity-40">
                {exporting ? "Making image…" : "Save / share story image"}
              </button>
            )}
          </div>

          <section className="mt-12" aria-busy={busy}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-stone-900 pb-3">
              <h2 className="serif min-w-0 text-2xl">Songs for this photo</h2>
              {result && <button onClick={() => { setSeed(s => s + 1); setPicked(0); }} disabled={busy}
                className="min-h-11 shrink-0 px-2 text-sm font-semibold text-stone-700 underline decoration-[#b4552d] decoration-2 underline-offset-4 disabled:opacity-40 sm:min-h-0">
                Different ones</button>}
            </div>
            {busy && !result && <div className="space-y-3 py-5" aria-label="Finding songs">{[0,1,2].map(i => <div key={i} className="skeleton h-14 w-full" />)}</div>}
            {!result && !busy && <p className="py-6 text-[15px] leading-relaxed text-stone-500">Add a photo first — songs appear here after Lumina reads it. Nothing is picked before you choose.</p>}
            <ol className={busy && result ? "opacity-50 transition-opacity" : "transition-opacity"}>
              {result?.songs.map((s, i) => (
                <li key={songId(s)} className="rise border-b border-stone-200" style={{ animationDelay: `${i * 45}ms` }}>
                  <div className="flex w-full min-w-0 items-start gap-3 py-4 sm:gap-4">
                    <button onClick={() => setPicked(i)} aria-pressed={i === picked} className="flex min-w-0 flex-1 items-baseline gap-3 text-left sm:gap-4">
                      {s.image
                        ? <img src={s.image} alt="" loading="lazy" className="h-11 w-11 shrink-0 self-center object-cover" />
                        : <span className={`serif w-11 shrink-0 self-center text-center text-lg ${i === picked ? "text-[#b4552d]" : "text-stone-400"}`}>{i + 1}</span>}
                      <span className="min-w-0 flex-1">
                        <span className={`block break-words text-[17px] leading-snug ${i === picked ? "font-semibold" : ""}`}>{s.title}</span>
                        <span className="block break-words text-sm leading-snug text-stone-500">{s.artist} · {s.genre} · {s.language} · {s.year}{s.fame < 0.45 ? " · hidden gem" : s.live ? " · live catalogue" : ""}</span>
                        <span className="mt-1 block text-[13px] leading-snug text-stone-500">{s.reason}</span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-stone-700">{s.match}%</span>
                    </button>
                    <span className="flex shrink-0 flex-col items-end">
                      {s.previewUrl && (
                        <button onClick={() => { setPicked(i); togglePlay(s); }}
                          aria-label={`${playing === songId(s) ? "Pause" : "Play"} preview of ${s.title}`}
                          className="flex min-h-11 min-w-11 items-center justify-center border border-stone-300 text-sm transition hover:border-stone-900 sm:min-h-9 sm:min-w-9">
                          {playing === songId(s) ? "❚❚" : "▶"}
                        </button>
                      )}
                      <button onClick={() => toggleSaved(s)} aria-pressed={saved.some(x => songId(x) === songId(s))}
                        className="min-h-11 px-1 text-[13px] font-medium text-stone-600 underline decoration-stone-300 underline-offset-4 hover:text-stone-900 sm:min-h-0 sm:py-1">
                        {saved.some(x => songId(x) === songId(s)) ? "Saved" : "Save"}
                      </button>
                    </span>
                  </div>
                </li>
              ))}
            </ol>
            <audio ref={audioRef} preload="none" onEnded={() => setPlaying(null)} onPause={() => setPlaying(null)} />
            {song && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <a href={song.spotifyUrl} target="_blank" rel="noreferrer" className="bg-stone-900 py-3.5 text-center font-semibold text-white transition hover:bg-[#b4552d]">Spotify</a>
                <a href={song.appleUrl ?? song.spotifyUrl} target="_blank" rel="noreferrer" className="border border-stone-900 py-3.5 text-center font-semibold transition hover:bg-stone-100">Apple Music</a>
              </div>
            )}
            {result?.catalogue && (
              <p className="mt-3 text-[13px] text-stone-500">Chosen from {result.catalogue.curated} curated songs{result.catalogue.live ? ` and ${result.catalogue.live} live catalogue finds` : ""}. Recently shown songs sit out, so lists do not repeat.</p>
            )}
          </section>

          <section className="mt-12">
            <h2 className="serif border-b border-stone-900 pb-3 text-2xl">Captions</h2>
            {!result && <p className="py-6 text-[15px] text-stone-500">Captions come with your photo. Tap one to put it on the story draft.</p>}
            <ul>
              {result?.captions.map((c, i) => (
                <li key={c.text} className="flex items-baseline justify-between gap-3 border-b border-stone-200 py-4 sm:gap-4">
                  <button onClick={() => setCaptionIdx(i)} aria-pressed={i === captionIdx} className="min-w-0 text-left">
                    <span className="label block">{c.tone}{i === captionIdx ? " · on story" : ""}</span>
                    <span className={`serif mt-1 block break-words text-lg leading-snug ${i === captionIdx ? "font-semibold" : ""}`}>{c.text}</span>
                  </button>
                  <button onClick={() => void copyCaption(c.text)}
                    className="min-h-11 shrink-0 px-1 text-sm font-medium text-stone-600 underline decoration-stone-300 underline-offset-4 hover:text-stone-900 sm:min-h-0">
                    {copied === c.text ? "Copied" : "Copy"}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {saved.length > 0 && (
            <section className="mt-12">
              <h2 className="serif border-b border-stone-900 pb-3 text-2xl">Saved songs</h2>
              <ul>
                {saved.map(s => (
                  <li key={songId(s)} className="flex items-baseline justify-between gap-3 border-b border-stone-200 py-3">
                    <a href={s.spotifyUrl} target="_blank" rel="noreferrer" className="min-w-0">
                      <span className="block break-words font-medium leading-snug">{s.title}</span>
                      <span className="block break-words text-sm text-stone-500">{s.artist}</span>
                    </a>
                    <button onClick={() => toggleSaved(s)} aria-label={`Remove ${s.title} from saved`}
                      className="min-h-11 shrink-0 px-1 text-sm text-stone-600 underline decoration-stone-300 underline-offset-4 hover:text-stone-900 sm:min-h-0">
                      Remove</button>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[13px] text-stone-500">Saved on this device only.</p>
            </section>
          )}
        </aside>
      </div>

      <footer className="mt-16 flex flex-col gap-2 border-t border-stone-300 pt-6 text-sm text-stone-500 sm:mt-20 sm:flex-row sm:flex-wrap sm:justify-between sm:gap-3">
        <span>Lumina — a Morningstar project</span>
        <span>{mode === "local" ? "On-device mode: your photo never leaves this browser." : "Cloud mode: a small copy is read once and not stored."}</span>
      </footer>
    </main>
  );
}
