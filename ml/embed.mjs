import fs from 'node:fs';
import { AutoProcessor, CLIPVisionModelWithProjection, RawImage, env } from '@huggingface/transformers';
env.allowLocalModels = false;
const base = new URL('.', import.meta.url).pathname;
const rows = fs.readFileSync(base + 'sample.csv', 'utf8').trim().split('\n').slice(1).map(l => { const [id, label, split, path] = l.split(','); return { id, label: +label, split, path: path.trim() }; });
const processor = await AutoProcessor.from_pretrained('Xenova/clip-vit-base-patch32');
const model = await CLIPVisionModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32', { dtype: 'q8' });
const out = [];
const t0 = Date.now();
for (let i = 0; i < rows.length; i += 16) {
  const batch = rows.slice(i, i + 16);
  const images = await Promise.all(batch.map(r => RawImage.read(r.path)));
  const inputs = await processor(images);
  const { image_embeds } = await model(inputs);
  const [n, d] = image_embeds.dims;
  for (let j = 0; j < n; j++) {
    const v = Array.from(image_embeds.data.slice(j * d, (j + 1) * d));
    const norm = Math.hypot(...v);
    out.push({ ...batch[j], emb: v.map(x => +(x / norm).toFixed(6)) });
  }
  if (i % 320 === 0) console.log(i, '/', rows.length, Math.round((Date.now() - t0) / 1000) + 's');
}
fs.writeFileSync(base + 'embeddings.json', JSON.stringify(out));
console.log('done', out.length, out[0].emb.length, Math.round((Date.now() - t0) / 1000) + 's');
