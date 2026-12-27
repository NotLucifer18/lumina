"use client";
import { useEffect, useRef, useState } from "react";
import type { AnalyzeResponse, PhotoSignals, Settings } from "@/lib/types";
import { GENRES } from "@/lib/catalog";

function signalsFromImage(img: HTMLImageElement): PhotoSignals {
  const c = document.createElement("canvas"); c.width = c.height = 96;
  const ctx = c.getContext("2d")!; ctx.drawImage(img, 0, 0, 96, 96);
  const d = ctx.getImageData(0, 0, 96, 96).data;
  let r=0,g=0,b=0,bright=0,sat=0,n=0; const lum:number[]=[]; const buckets=new Map<string,number>();
  for (let i=0;i<d.length;i+=16){const R=d[i],G=d[i+1],B=d[i+2];r+=R;g+=G;b+=B;n++;
    const l=(R+G+B)/3/255;bright+=l;lum.push(l);
    const mx=Math.max(R,G,B),mn=Math.min(R,G,B);sat+=mx? (mx-mn)/mx:0;
    const hex="#"+[R,G,B].map(v=>(v>>4<<4).toString(16).padStart(2,"0")).join("");
    buckets.set(hex,(buckets.get(hex)??0)+1);}
  const mean=bright/n, contrast=Math.min(1,Math.sqrt(lum.reduce((a,x)=>a+(x-mean)**2,0)/lum.length)*3);
  return { dominantColors:[...buckets].sort((a,b2)=>b2[1]-a[1]).slice(0,5).map(([k])=>k),
    brightness:mean, warmth:(r/n-b/n)/255, saturation:sat/n, contrast };
}
const SAMPLES=[
 {name:"Golden hour",gradient:"linear-gradient(165deg,#f6c177,#e88ca0 55%,#7c6aae)",signals:{dominantColors:["#f6c177","#e88ca0","#7c6aae"],brightness:.58,warmth:.55,saturation:.6,contrast:.45}},
 {name:"City night",gradient:"linear-gradient(165deg,#16202b,#274156 60%,#7a5c7e)",signals:{dominantColors:["#16202b","#274156","#c9a86a"],brightness:.22,warmth:-.12,saturation:.38,contrast:.6}},
 {name:"Beach day",gradient:"linear-gradient(165deg,#9fd8e8,#5aa7c7 55%,#f2d492)",signals:{dominantColors:["#9fd8e8","#f2d492","#ffffff"],brightness:.74,warmth:.04,saturation:.55,contrast:.35}},
];
const MOODS=["auto","calm","joyful","melancholic","energetic","romantic","dreamy"];
const LANGS=["any","english","hindi","tamil"]; const TONES=["any","minimal","poetic","playful"];

function Group({label,value,options,onChange}:{label:string;value:string;options:string[];onChange:(v:string)=>void}){
  return <div><p className="text-[11px] font-semibold uppercase tracking-[.18em] text-stone-400">{label}</p>
  <div className="mt-2 flex flex-wrap gap-1.5">{options.map(o=>
    <button key={o} onClick={()=>onChange(o)} className={`rounded-full px-3 py-1.5 text-[13px] capitalize transition ${value===o?"bg-stone-900 text-white":"bg-white text-stone-600 ring-1 ring-stone-200 hover:ring-stone-400"}`}>{o}</button>)}
  </div></div>;
}

export default function Home(){
  const [preview,setPreview]=useState<string|null>(null);
  const [gradient,setGradient]=useState(SAMPLES[0].gradient);
  const [signals,setSignals]=useState<PhotoSignals>(SAMPLES[0].signals);
  const [result,setResult]=useState<AnalyzeResponse|null>(null);
  const [settings,setSettings]=useState<Settings>({language:"any",mood:"auto",genre:"any",tone:"any"});
  const [loading,setLoading]=useState(false); const [copied,setCopied]=useState("");
  const [drag,setDrag]=useState(false); const input=useRef<HTMLInputElement>(null);
  const [picked,setPicked]=useState(0);

  useEffect(()=>{ let live=true; setLoading(true);
    fetch("/api/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({signals,settings})})
      .then(r=>r.json()).then(j=>{if(live){setResult(j);setPicked(0);}}).finally(()=>live&&setLoading(false));
    return ()=>{live=false}; },[signals,settings]);

  function onFile(file:File){ const url=URL.createObjectURL(file); setPreview(url);
    const img=new Image(); img.onload=()=>setSignals({...signalsFromImage(img),fileName:file.name}); img.src=url; }
  const song=result?.songs[picked]??result?.songs[0]; const caption=result?.captions[0];

  return <main className="mx-auto max-w-6xl px-5 pb-16 pt-8 sm:px-8">
    <nav className="flex items-center justify-between">
      <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-full bg-stone-900 text-amber-200 serif text-lg">L</span>
      <span className="serif text-2xl tracking-tight">Lumina</span></div>
      <span className="hidden text-sm text-stone-500 sm:block">by Morningstar</span>
    </nav>

    <header className="mx-auto max-w-2xl pt-14 text-center">
      <p className="text-[11px] font-semibold uppercase tracking-[.28em] text-rose-400">Photo · Mood · Music</p>
      <h1 className="serif mt-4 text-5xl leading-[1.05] tracking-tight sm:text-6xl">Your photo already<br/><em className="text-rose-500">knows its song.</em></h1>
      <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-stone-500">Add a photo. Lumina reads its light and colour, then finds the song and caption that belong with it.</p>
    </header>

    <div className="mt-12 grid gap-6 lg:grid-cols-[1fr_380px]">
      <section className="space-y-6">
        <div onClick={()=>input.current?.click()}
          onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)}
          onDrop={e=>{e.preventDefault();setDrag(false);const f=e.dataTransfer.files[0];if(f)onFile(f)}}
          className={`cursor-pointer overflow-hidden rounded-[28px] bg-white shadow-[0_20px_60px_-30px_rgba(60,40,20,.35)] ring-1 transition ${drag?"ring-2 ring-rose-400":"ring-stone-200/70"}`}>
          {preview ? <img src={preview} alt="Your photo" className="max-h-[440px] w-full object-cover"/>
          : <div className="px-6 py-16 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-2xl text-amber-600 ring-1 ring-amber-100">＋</div>
              <p className="serif mt-5 text-2xl">Add your photo</p>
              <p className="mt-2 text-sm text-stone-500">Tap or drop an image — it never leaves your browser.</p></div>}
        </div>
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={e=>e.target.files?.[0]&&onFile(e.target.files[0])}/>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-stone-400">Try</span>
          {SAMPLES.map(s=><button key={s.name} onClick={()=>{setPreview(null);setGradient(s.gradient);setSignals(s.signals)}}
            className="rounded-full px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:opacity-90" style={{background:s.gradient}}>{s.name}</button>)}
        </div>

        <div className="rounded-[28px] bg-white p-6 shadow-[0_20px_60px_-35px_rgba(60,40,20,.4)] ring-1 ring-stone-200/70">
          <div className="flex items-baseline justify-between"><h2 className="serif text-2xl">Settings</h2><span className="text-xs text-stone-400">updates instantly</span></div>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Group label="Language" value={settings.language} options={LANGS} onChange={v=>setSettings({...settings,language:v as Settings["language"]})}/>
            <Group label="Mood" value={settings.mood} options={MOODS} onChange={v=>setSettings({...settings,mood:v as Settings["mood"]})}/>
            <Group label="Genre" value={settings.genre} options={GENRES} onChange={v=>setSettings({...settings,genre:v})}/>
            <Group label="Caption tone" value={settings.tone} options={TONES} onChange={v=>setSettings({...settings,tone:v as Settings["tone"]})}/>
          </div>
        </div>

        {result && <div className="rounded-[28px] bg-white p-6 ring-1 ring-stone-200/70">
          <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-stone-400">Vibe detected {loading&&"· reading…"}</p>
          <p className="serif mt-2 text-3xl capitalize">{result.analysis.mood} <span className="text-stone-300">·</span> <span className="text-2xl text-stone-500">{result.analysis.scene}</span></p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {result.analysis.palette.map(c=><span key={c} title={c} className="h-7 w-7 rounded-full ring-1 ring-black/10" style={{background:c}}/>)}
            {result.analysis.tags.slice(2).map(t=><span key={t} className="rounded-full bg-stone-100 px-3 py-1 text-[13px] text-stone-600">{t}</span>)}
          </div>
          <p className="mt-4 leading-relaxed text-stone-500">{result.analysis.reason}</p>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-400 transition-all" style={{width:`${result.analysis.energy*100}%`}}/></div>
          <p className="mt-2 text-xs text-stone-400">Energy {Math.round(result.analysis.energy*100)}%</p>
        </div>}
      </section>

      <aside className="space-y-6">
        <div className="relative mx-auto w-full max-w-[320px] overflow-hidden rounded-[32px] shadow-[0_35px_80px_-35px_rgba(60,30,40,.55)]">
          <div className="relative flex aspect-[9/16] flex-col justify-between p-6 text-white" style={{background:gradient}}>
            {preview&&<img src={preview} alt="" className="absolute inset-0 h-full w-full object-cover"/>}
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20"/>
            <p className="relative text-[11px] font-semibold uppercase tracking-[.28em]">Lumina</p>
            <div className="relative">
              <p className="serif text-[26px] leading-snug">{caption?.text??"…"}</p>
              {song&&<a href={song.spotifyUrl} target="_blank" rel="noreferrer" className="mt-4 flex items-center gap-3 rounded-2xl bg-white/15 p-3 backdrop-blur transition hover:bg-white/25">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-stone-900">▶</span>
                <span className="min-w-0"><span className="block truncate font-semibold">{song.title}</span>
                <span className="block truncate text-sm text-white/75">{song.artist}</span></span></a>}
            </div>
          </div>
        </div>

        <section>
          <h2 className="serif text-2xl">Songs for this photo</h2>
          <ul className="mt-4 space-y-2.5">{result?.songs.map((s,i)=>
            <li key={s.title+s.artist}><button onClick={()=>setPicked(i)}
              className={`w-full rounded-2xl p-4 text-left ring-1 transition ${i===picked?"bg-stone-900 text-white ring-stone-900":"bg-white ring-stone-200/70 hover:ring-stone-300"}`}>
              <span className="flex items-baseline justify-between gap-3"><span className="font-semibold">{s.title}</span>
              <span className={`shrink-0 text-sm font-semibold ${i===picked?"text-amber-300":"text-rose-500"}`}>{s.match}%</span></span>
              <span className={`mt-0.5 block text-sm ${i===picked?"text-white/70":"text-stone-500"}`}>{s.artist} · {s.genre} · {s.language}</span>
            </button></li>)}
          </ul>
          {song&&<a href={song.spotifyUrl} target="_blank" rel="noreferrer" className="mt-4 block rounded-full bg-[#1db954] py-3 text-center font-semibold text-black transition hover:brightness-105">Open in Spotify</a>}
        </section>

        <section>
          <h2 className="serif text-2xl">Captions</h2>
          <ul className="mt-4 space-y-2.5">{result?.captions.map(c=>
            <li key={c.text} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200/70">
              <span><span className="mb-1 block text-[10px] font-semibold uppercase tracking-[.18em] text-stone-400">{c.tone}</span>{c.text}</span>
              <button onClick={()=>{navigator.clipboard.writeText(c.text);setCopied(c.text)}}
                className="shrink-0 rounded-full bg-stone-100 px-3.5 py-1.5 text-sm font-medium transition hover:bg-stone-200">{copied===c.text?"Copied":"Copy"}</button>
            </li>)}
          </ul>
        </section>
      </aside>
    </div>
    <footer className="mt-16 border-t border-stone-200 pt-6 text-center text-sm text-stone-400">Lumina · a Morningstar project</footer>
  </main>;
}
