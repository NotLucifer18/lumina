import fs from 'node:fs';
import { AutoTokenizer, CLIPTextModelWithProjection, env } from '@huggingface/transformers';
env.allowLocalModels=false;
const prompts=['a photo of buildings','a photo of a forest','a photo of a glacier','a photo of mountains','a photo of the sea','a photo of a street'];
const tok=await AutoTokenizer.from_pretrained('Xenova/clip-vit-base-patch32');
const model=await CLIPTextModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32',{dtype:'q8'});
const {text_embeds}=await model(tok(prompts,{padding:true,truncation:true}));
const [n,d]=text_embeds.dims, out=[];
for(let j=0;j<n;j++){const v=Array.from(text_embeds.data.slice(j*d,(j+1)*d));const norm=Math.hypot(...v);out.push(v.map(x=>x/norm));}
fs.writeFileSync('ml/text_emb.json',JSON.stringify(out)); console.log(n,d);
