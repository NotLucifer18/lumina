import type { Analysis, Settings, Song } from "./types";
let cached:{token:string;expires:number}|null=null;
async function token():Promise<string|null>{
 const id=process.env.SPOTIFY_CLIENT_ID,secret=process.env.SPOTIFY_CLIENT_SECRET;
 if(!id||!secret)return null;
 if(cached&&cached.expires>Date.now())return cached.token;
 const res=await fetch("https://accounts.spotify.com/api/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded",Authorization:"Basic "+Buffer.from(`${id}:${secret}`).toString("base64")},body:"grant_type=client_credentials"});
 if(!res.ok)return null; const j=await res.json();
 cached={token:j.access_token,expires:Date.now()+(j.expires_in-60)*1000}; return cached.token;
}
export async function spotifySongs(a:Analysis,s:Settings):Promise<Song[]>{
 const t=await token(); if(!t)return[];
 const q=`${a.mood} ${a.aesthetic??""} ${s.language==="any"?"":s.language} ${s.genre==="any"?"indie":s.genre}`;
 const res=await fetch(`https://api.spotify.com/v1/search?type=track&limit=25&q=${encodeURIComponent(q)}`,{headers:{Authorization:`Bearer ${t}`},signal:AbortSignal.timeout(5000)});
 if(!res.ok)return[]; const j=await res.json();
 interface Track{name:string;artists:{name:string}[];album?:{release_date?:string;images?:{url:string}[]};popularity?:number;external_urls:{spotify:string};preview_url?:string|null}
 return ((j.tracks?.items??[]) as Track[]).map((tr):Song=>{const year=Number(String(tr.album?.release_date??"").slice(0,4))||2020;return{
  title:tr.name,artist:tr.artists.map(x=>x.name).join(", "),
  language:(s.language==="any"?"english":s.language) as Song["language"],moods:[a.mood],energy:a.energy,
  genre:s.genre==="any"?"indie":s.genre,scenes:a.sceneKey?[a.sceneKey]:[],aesthetics:a.aesthetic?[a.aesthetic]:[],
  era:year<2000?"classic":year<2010?"2000s":year<2020?"2010s":"recent",year,
  fame:typeof tr.popularity==="number"?tr.popularity/100:.5,note:"live Spotify catalogue",
  reason:"",match:0,spotifyUrl:tr.external_urls.spotify,previewUrl:tr.preview_url??null,
  image:tr.album?.images?.[0]?.url??null,live:true};});
}
