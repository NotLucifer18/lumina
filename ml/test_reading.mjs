import fs from 'node:fs';
import { pipeline, RawImage, env } from '@huggingface/transformers';
env.allowLocalModels=false;
const clf=await pipeline('zero-shot-image-classification','Xenova/clip-vit-base-patch32',{dtype:'q8'});
const SCENES=[["sunset","a photo of a sunset or sunrise sky at golden hour"],["city-night","a photo of a city street at night with lights"],["city","a photo of a busy city street in daylight"],["beach","a photo of the sea, a beach or a lake"],["mountains","a photo of mountains, forest or countryside"],["cafe","a photo of a café, restaurant or coffee on a table"],["portrait","a photo of a person, a portrait with the face close to camera"],["rain","a photo of rain, wet streets and moody weather"],["party","a photo of a celebration, party or concert"],["home","a photo of a cozy indoor room at home"],["road","a photo of a road trip, highway or car window view"],["school","a photo of school or college students in a classroom"],["wedding","a photo of a wedding or festive traditional celebration"],["garden","a photo of a garden, flowers and greenery"],["snow","a photo of snow and winter in cold light"],["food","a photo of food or a table setting"],["night","a photo of the night sky, stars or the moon"],["bedroom","a photo of a bedroom, bed and pillows"],["pet","a photo of a pet animal, a cat or a dog close to camera"]];
const SUBJECTS=[["solo portrait","a photo of exactly one person alone, nobody else in the photo"],["couple","a photo of exactly two people together, a couple"],["friends","a photo of three or more people, a group of friends together"],["landscape","a photo of a landscape with no people in it"],["place","a photo of a place, building or street with no people close to camera"],["object","a photo of an object, food or a small detail, no people"],["pet","a photo of a cat, dog or other pet animal"],["screenshot","a screenshot of a phone or computer screen with text and graphics"]];
const MOODS=[["calm","a photo of a calm, peaceful, quiet moment"],["joyful","a photo of a joyful, happy, bright moment"],["melancholic","a photo of a melancholic, lonely, wistful scene"],["energetic","a photo of an energetic, lively, exciting scene"],["romantic","a photo of a romantic moment in warm golden light"],["dreamy","a photo of a dreamy, soft, ethereal scene"],["nostalgic","a photo that feels like an old memory on film"],["confident","a photo of a confident, stylish portrait, main character energy"]];
const ALL=[...new Set([...SCENES,...SUBJECTS,...MOODS].map(x=>x[1]))];
const head=JSON.parse(fs.readFileSync('ml/scene_head.json','utf8'));
// pick one Intel test image per class
const rows=fs.readFileSync('ml/sample.csv','utf8').trim().split('\n').slice(1).map(l=>l.split(','));
const intel={}; for(const [id,label,split,path] of rows){ if(split.trim()==='test' && !(label in intel)) intel[['buildings','forest','glacier','mountain','sea','street'][label]]=path.trim(); }
const images={rose:'/home/hatch/workspace/instagram/lucilovescatsss-pic-post.jpg',
 tiger:'https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/tiger.jpg',
 cats:'https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/cats.jpg',
 football:'https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/football-match.jpg',
 screenshot:'docs/screenshots/02-result.png', ...intel};
function group(logScore,pairs){const raw=pairs.map(([key,label])=>({key,log:logScore.get(label)??-20}));const mx=Math.max(...raw.map(r=>r.log));const e=raw.map(r=>Math.exp(r.log-mx));const s=e.reduce((a,b)=>a+b,0);return raw.map((r,i)=>({key:r.key,score:e[i]/s})).sort((a,b)=>b.score-a.score);}
for(const [name,img] of Object.entries(images)){
  const rows2=await clf(img,ALL,{hypothesis_template:'{}'});
  const logScore=new Map(rows2.map(r=>[r.label,Math.log(Math.max(r.score,1e-9))]));
  const sc=group(logScore,SCENES), su=group(logScore,SUBJECTS), mo=group(logScore,MOODS);
  // head
  let headStr='';
  try{
    const raw=await RawImage.read(img); const {pixel_values}=await clf.processor(raw);
    const out=await clf.model({...clf.tokenizer(['a photo'],{padding:true,truncation:true}),pixel_values});
    const emb=out.image_embeds.data, norm=Math.hypot(...emb);
    const logits=head.coef.map((row,i)=>head.intercept[i]+row.reduce((a,w,j)=>a+w*(emb[j]/norm),0));
    const mx=Math.max(...logits), pr=logits.map(x=>Math.exp(x-mx)), sum=pr.reduce((a,b)=>a+b,0);
    const best=pr.indexOf(Math.max(...pr));
    headStr=` head=${head.classes[best]}(${(pr[best]/sum).toFixed(2)})`;
  }catch(e){headStr=' headERR '+e.message;}
  console.log(name,'scene',sc.slice(0,2).map(x=>`${x.key}=${x.score.toFixed(2)}`).join('/'),'subject',su[0].key,'mood',mo.slice(0,2).map(x=>`${x.key}=${x.score.toFixed(2)}`).join('/'),headStr);
}
