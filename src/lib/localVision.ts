import type { Analysis, Mood, PhotoSignals } from "./types";
/** On-device CLIP, ensemble prompts + colour signals. Photo never leaves browser. */
const MOODS:Record<Mood,string[]>={
 calm:["a calm peaceful quiet scene","a serene relaxed moment, soft light"],
 joyful:["a joyful happy bright moment","people laughing, celebration, sunshine"],
 melancholic:["a melancholic lonely wistful scene","sad, missing someone, grey light"],
 energetic:["an energetic lively exciting scene","movement, party, city energy"],
 romantic:["a romantic scene in warm golden light","a couple in love at sunset"],
 dreamy:["a dreamy soft ethereal scene","soft focus, clouds, gentle haze"],
 nostalgic:["a nostalgic old memory, film photograph","vintage, childhood, looking back"],
 confident:["a confident stylish portrait, main character","bold fashion, self-assured pose"],
};
const SCENES:[string,string][]=[
 ["sunset","a sunset or sunrise sky, golden hour"],["city-night","a city street at night with lights"],
 ["city","a busy city street in daylight"],["beach","the sea, a beach or a lake"],
 ["mountains","mountains, forest or countryside"],["cafe","a café, restaurant or coffee on a table"],
 ["portrait","a person portrait, face close to camera"],["rain","rain, wet streets, moody weather"],
 ["party","a celebration, party or concert"],["home","a cozy indoor room at home"],
 ["road","a road trip, highway, car window view"],["school","school, college, students, classroom"],
 ["wedding","a wedding or festive traditional celebration"],["garden","garden, flowers, greenery"],
 ["snow","snow, winter, cold light"],["food","food, coffee or a table setting"],
];
const AESTHETICS:[string,string][]=[
 ["soft-dark","dark moody aesthetic, low light, cinematic"],["golden","warm golden hour aesthetic"],
 ["film","film photograph, grain, vintage colours"],["vintage","retro vintage aesthetic, old photo"],
 ["neon","neon night aesthetic, city lights"],["soft","soft pastel aesthetic, gentle colours"],
 ["ethereal","ethereal dreamy aesthetic, haze and light"],["americana","americana road aesthetic, open sky"],
 ["cinematic","cinematic movie still, dramatic composition"],["bedroom-pop","bedroom, mirror selfie, casual aesthetic"],
];
const LIGHT:[string,string][]=[["golden hour","golden hour sunlight"],["night","night, artificial lights"],["soft daylight","soft diffused daylight"],["hard daylight","bright harsh midday sun"],["rainy grey","overcast rainy grey light"],["indoor warm","warm indoor lamp light"]];
type Clf=(image:string,labels:string[])=>Promise<{label:string;score:number}[]>;
let promise:Promise<Clf>|null=null;
export function preloadLocalVision(onProgress?:(pct:number)=>void){
 if(!promise){
  promise=(async()=>{const {pipeline,env}=await import("@huggingface/transformers");env.allowLocalModels=false;
   const clf=await pipeline("zero-shot-image-classification","Xenova/clip-vit-base-patch32",{dtype:"q8",
    progress_callback:(p:{status?:string;progress?:number})=>{if(p.status==="progress"&&typeof p.progress==="number")onProgress?.(Math.round(p.progress));}});
   return clf as unknown as Clf;})();
  promise.catch(()=>{promise=null;});
 }
 return promise;
}
function pick<T extends string>(rows:{label:string;score:number}[],pairs:[T,string][]){
 const m=new Map(pairs.map(([k,v])=>[v,k]));
 return rows.map(r=>({key:m.get(r.label) as T,score:r.score})).filter(r=>r.key).sort((a,b)=>b.score-a.score);
}
export async function localVisionAnalysis(image:string,sig:PhotoSignals,onProgress?:(pct:number)=>void):Promise<Analysis>{
 const clf=await preloadLocalVision(onProgress);
 const moodLabels=Object.values(MOODS).flat();
 const [moodRows,sceneRows,aesRows,lightRows]=await Promise.all([
  clf(image,moodLabels),clf(image,SCENES.map(s=>s[1])),clf(image,AESTHETICS.map(s=>s[1])),clf(image,LIGHT.map(s=>s[1]))]);
 // ensemble: average the two phrasings per mood, then blend colour evidence
 const moodScore=new Map<Mood,number>();
 for(const r of moodRows){const m=(Object.keys(MOODS)as Mood[]).find(k=>MOODS[k].includes(r.label));if(m)moodScore.set(m,(moodScore.get(m)??0)+r.score/2);}
 if(sig.warmth>.3)moodScore.set("romantic",(moodScore.get("romantic")??0)+.06);
 if(sig.brightness<.3)moodScore.set("melancholic",(moodScore.get("melancholic")??0)+.05);
 if(sig.saturation>.55&&sig.brightness>.55)moodScore.set("joyful",(moodScore.get("joyful")??0)+.06);
 if((sig.contrast??.4)>.55)moodScore.set("confident",(moodScore.get("confident")??0)+.04);
 const moods=[...moodScore].sort((a,b)=>b[1]-a[1]);
 const mood=moods[0][0], second=moods[1]?.[0];
 const scenes=pick(sceneRows,SCENES), aes=pick(aesRows,AESTHETICS), lights=pick(lightRows,LIGHT);
 const sceneKey=scenes[0]?.key??"home", aesthetic=aes[0]?.key??"soft", light=lights[0]?.key??"soft daylight";
 const sceneName:Record<string,string>={sunset:"golden hour", "city-night":"city at night",city:"city street",beach:"by the water",mountains:"mountains / countryside",cafe:"café moment",portrait:"portrait",rain:"rainy moment",party:"celebration",home:"quiet indoor moment",road:"on the road",school:"school days",wedding:"celebration",garden:"in the garden",snow:"winter light",food:"table moment"};
 const baseEnergy:Record<Mood,number>={energetic:.82,joyful:.68,confident:.66,romantic:.45,nostalgic:.42,dreamy:.35,calm:.3,melancholic:.26};
 const energy=Math.min(1,Math.max(.08,baseEnergy[mood]+(sig.saturation-.4)*.18+((sig.contrast??.4)-.4)*.12));
 const tags=[sceneName[sceneKey],aesthetic,light,...(second?[`${second} underneath`]:[]),sig.warmth>.2?"warm tones":sig.warmth<-.1?"cool tones":"balanced tones"];
 return{mood,scene:sceneName[sceneKey],sceneKey,aesthetic,light,emotion:second?`${mood} with ${second} underneath`:mood,
  setting:sceneName[sceneKey],energy:Math.round(energy*100)/100,tags,palette:sig.dominantColors.slice(0,5),source:"vision",
  confidence:Math.round(Math.min(.98,moods[0][1]*2.2)*100)/100,
  reason:`Read on your device: ${sceneName[sceneKey]}, ${light}, ${aesthetic} feel — mostly ${mood}${second?`, with ${second} underneath`:""}. Songs are ranked on that mix, not just colour.`};
}
