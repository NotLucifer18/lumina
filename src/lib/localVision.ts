import type { Analysis, Mood, PhotoSignals } from "./types";

/**
 * Real vision that never leaves the device.
 * CLIP (Xenova/clip-vit-base-patch32, quantized) runs in the browser via
 * Transformers.js — the model downloads once (~90 MB, cached by the browser),
 * then every photo is read locally. No photo is uploaded in this mode.
 */

const MOOD_LABELS: Record<Mood, string> = {
  calm: "a calm, peaceful, quiet scene",
  joyful: "a joyful, happy, bright moment",
  melancholic: "a melancholic, lonely, wistful scene",
  energetic: "an energetic, lively, exciting scene",
  romantic: "a romantic scene in warm golden light",
  dreamy: "a dreamy, soft, ethereal scene",
};

const SCENE_LABELS = [
  "a sunset or sunrise sky",
  "a city street",
  "the sea, a beach or a lake",
  "mountains, forest or countryside",
  "a café, restaurant or indoor room",
  "a person or people, a portrait",
  "a night scene with lights",
  "rain, clouds or moody weather",
  "a celebration or party",
  "food, coffee or a table setting",
];

type Classifier = (image: string, labels: string[]) => Promise<{ label: string; score: number }[]>;

let classifierPromise: Promise<Classifier> | null = null;

function loadClassifier(onProgress?: (pct: number) => void): Promise<Classifier> {
  if (!classifierPromise) {
    classifierPromise = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.allowLocalModels = false;
      const clf = await pipeline("zero-shot-image-classification", "Xenova/clip-vit-base-patch32", {
        dtype: "q8",
        progress_callback: (p: { status?: string; progress?: number }) => {
          if (p.status === "progress" && typeof p.progress === "number") onProgress?.(Math.round(p.progress));
        },
      });
      return clf as unknown as Classifier;
    })();
    classifierPromise.catch(() => { classifierPromise = null; });
  }
  return classifierPromise;
}

export async function localVisionAnalysis(
  imageDataUrl: string,
  signals: PhotoSignals,
  onProgress?: (pct: number) => void,
): Promise<Analysis> {
  const clf = await loadClassifier(onProgress);
  const moodLabels = Object.values(MOOD_LABELS);
  const [moods, scenes] = await Promise.all([
    clf(imageDataUrl, moodLabels),
    clf(imageDataUrl, SCENE_LABELS),
  ]);
  const topMood = moods[0];
  const mood = (Object.keys(MOOD_LABELS) as Mood[]).find(m => MOOD_LABELS[m] === topMood.label) ?? "calm";
  const scene = scenes[0].label.replace(/^an? /, "");
  const tags = [
    ...scenes.slice(0, 2).map(s => s.label.replace(/^an? /, "")),
    ...moods.slice(1, 3).map(m => m.label.replace(/^an? /, "").split(",")[0]),
  ];
  const energy = Math.min(1, Math.max(0.08,
    (mood === "energetic" ? 0.8 : mood === "joyful" ? 0.65 : mood === "romantic" ? 0.45
      : mood === "dreamy" ? 0.35 : mood === "calm" ? 0.3 : 0.25)
    + (signals.saturation - 0.4) * 0.2));
  return {
    mood,
    scene,
    energy: Math.round(energy * 100) / 100,
    tags,
    reason: `Read on your device: this looks like ${scenes[0].label}, and the feeling is ${mood} (${Math.round(topMood.score * 100)}% match). A ${mood} track will sit naturally under it.`,
    palette: signals.dominantColors.slice(0, 5),
    source: "vision",
  };
}
