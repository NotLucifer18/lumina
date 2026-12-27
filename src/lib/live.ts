import type { Analysis, Settings, Song } from "./types";
const cache=new Map<string,{at:number;songs:Song[]}>();
const LANGQ:Record<string,string>={english:"",hindi:"hindi",tamil:"tamil",telugu:"telugu",malayalam:"malayalam",kannada:"kannada",punjabi:"punjabi",bengali:"bengali",marathi:"marathi",urdu:"urdu",korean:"korean",japanese:"japanese",spanish:"spanish",french:"french",arabic:"arabic",russian:"russian",portuguese:"portuguese",italian:"italian",german:"german",chinese:"chinese",instrumental:"instrumental",any:""};
function queries(a:Analysis,s:Settings):string[]{
 const lang=LANGQ[s.language]??"";
 const genre=s.genre!=="any"?s.genre:(a.aesthetic==="soft-dark"?"dream pop":a.mood==="nostalgic"?"indie folk":"indie");
 const base=[`${a.mood} ${genre} ${lang}`,`${a.sceneKey??a.scene} ${a.mood} song ${lang}`,`${a.aesthetic??""} ${genre} ${lang}`,`${a.emotion??a.mood} ${s.discovery==="hidden"?"underrated indie":""} ${lang}`];
 return [...new Set(base.map(x=>x.replace(/\s+/g," ").trim()))].slice(0,4);
}
async function itunes(q:string,a:Analysis,s:Settings):Promise<Song[]>{
 const url=`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=25&country=IN`;
 const res=await fetch(url,{signal:AbortSignal.timeout(5000),next:{revalidate:86400}} as RequestInit);
 if(!res.ok)return[];
 const j=await res.json();
 return (j.results??[]).filter((r:any)=>r.trackName&&r.artistName).map((r:any):Song=>{
  const year=Number(String(r.releaseDate??"").slice(0,4))||2020;
  return{title:r.trackName,artist:r.artistName,language:(s.language==="any"?"english":s.language) as Song["language"],
  moods:[a.mood],energy:a.energy,genre:String(r.primaryGenreName??"music").toLowerCase(),
  scenes:a.sceneKey?[a.sceneKey]:[],aesthetics:a.aesthetic?[a.aesthetic]:[],
  era:year<2000?"classic":year<2010?"2000s":year<2020?"2010s":"recent",year,fame:.68,
  note:`live catalogue find for “${q}”`,reason:"",match:0,
  spotifyUrl:`https://open.spotify.com/search/${encodeURIComponent(`${r.trackName} ${r.artistName}`)}`,
  appleUrl:r.trackViewUrl,previewUrl:r.previewUrl??null,
  image:r.artworkUrl100?.replace("100x100","300x300")??null,live:true};
 });
}
export async function liveSongs(a:Analysis,s:Settings):Promise<Song[]>{
 const key=queries(a,s).join("|");
 const hit=cache.get(key); if(hit&&Date.now()-hit.at<3600_000)return hit.songs;
 try{
  const all=(await Promise.all(queries(a,s).map(q=>itunes(q,a,s).catch(()=>[])))).flat();
  const seen=new Set<string>(); const songs=all.filter(x=>{const k=`${x.title}|${x.artist}`.toLowerCase();if(seen.has(k))return false;seen.add(k);return true;});
  cache.set(key,{at:Date.now(),songs}); return songs;
 }catch{return[]}
}
