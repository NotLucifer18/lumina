# Lumina scene head training

Trained model: multinomial logistic regression on frozen CLIP ViT-B/32
(q8, same weights the browser runs) image embeddings, 6 outdoor scenes.

- Data: Intel Image Classification (Kaggle `puneet6060/intel-image-classification`),
  fetched via the HF mirror `prithivMLmods/OpenScene-Classification` parquet
  (Kaggle API token was not accessible from this environment; Kaggle login
  is saved in Secure Vault for a browser download of the original).
- Sample: 300/class stratified, seed 42 -> 1,440 train / 360 held-out test.
- Embeddings: `embed.mjs` (Transformers.js, Xenova/clip-vit-base-patch32 q8).
- Train/eval: `train_head.py` (scikit-learn LogisticRegression).
- Result: held-out accuracy 0.936 vs 0.908 for zero-shot CLIP prompts
  (`text_emb.mjs`) on the same test split.
- Browser: weights exported to `src/lib/sceneHead.ts` (~26 KB); applied in
  `src/lib/localVision.ts` only to refine outdoor scenes, gated at p>0.55.
- SigLIP base patch16 was evaluated and rejected: worse rankings with
  Lumina's prompts, ~200 MB download, slower inference.
