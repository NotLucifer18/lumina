import type { Analysis, Mood, PhotoSignals } from "./types";
/** On-device CLIP. Photo never leaves the browser.
 *
 * Accuracy notes (the old version read vibes badly):
 * - Prompts are written the way CLIP was trained ("a photo of …"), and each
 *   mood gets three *different* phrasings; we aggregate with max+mean so one
 *   lucky phrasing cannot win alone, and a mood must be consistent.
 * - Scene / light / subject are read first and used as priors: a party is not
 *   "melancholic" because it is dark, a solo portrait is not "romantic"
 *   because it is warm, rain is not "joyful" because it is bright.
 * - Colour signals only break ties / set energy; they no longer override
 *   what is actually in the frame.
 * - Confidence comes from the margin between the top two moods, and a weak
 *   reading says so instead of sounding certain.
 */
const MOODS: Record<Mood, string[]> = {
  calm: ["a photo of a calm, peaceful, quiet moment", "a photo of someone relaxed and at ease in soft light", "a photo with a serene, still, unhurried feeling"],
  joyful: ["a photo of a joyful, happy, bright moment", "a photo of people laughing and celebrating in sunshine", "a photo with a cheerful, carefree, sunny feeling"],
  melancholic: ["a photo of a melancholic, lonely, wistful scene", "a photo of someone sad, missing someone, in grey light", "a photo with a quiet ache, like the end of something"],
  energetic: ["a photo of an energetic, lively, exciting scene", "a photo full of movement, music and city energy", "a photo with a loud, electric, high-energy feeling"],
  romantic: ["a photo of a romantic moment in warm golden light", "a photo of a couple in love at sunset", "a photo with a tender, intimate, soft-hearted feeling"],
  dreamy: ["a photo of a dreamy, soft, ethereal scene", "a photo with soft focus, clouds and gentle haze", "a photo that feels like a half-remembered dream"],
  nostalgic: ["a photo that feels like an old memory on film", "a vintage photo of childhood, looking back", "a photo with a nostalgic, wistful, throwback feeling"],
  confident: ["a photo of a confident, stylish portrait, main character energy", "a photo of someone in bold fashion with a self-assured pose", "a photo with a cool, unbothered, powerful feeling"],
};
const SCENES: [string, string][] = [
  ["sunset", "a photo of a sunset or sunrise sky at golden hour"], ["city-night", "a photo of a city street at night with lights"],
  ["city", "a photo of a busy city street in daylight"], ["beach", "a photo of the sea, a beach or a lake"],
  ["mountains", "a photo of mountains, forest or countryside"], ["cafe", "a photo of a café, restaurant or coffee on a table"],
  ["portrait", "a photo of a person, a portrait with the face close to camera"], ["rain", "a photo of rain, wet streets and moody weather"],
  ["party", "a photo of a celebration, party or concert"], ["home", "a photo of a cozy indoor room at home"],
  ["road", "a photo of a road trip, highway or car window view"], ["school", "a photo of school or college students in a classroom"],
  ["wedding", "a photo of a wedding or festive traditional celebration"], ["garden", "a photo of a garden, flowers and greenery"],
  ["snow", "a photo of snow and winter in cold light"], ["food", "a photo of food or a table setting"],
];
const SUBJECTS: [string, string][] = [
  ["solo portrait", "a photo of one person alone, posing for the camera"],
  ["couple", "a photo of two people together, a couple"],
  ["friends", "a photo of a group of friends together"],
  ["landscape", "a photo of a landscape with no people in it"],
  ["place", "a photo of a place, building or street with no people close to camera"],
  ["object", "a photo of an object, food or a small detail, no people"],
];
const AESTHETICS: [string, string][] = [
  ["soft-dark", "a dark, moody, cinematic photo in low light"], ["golden", "a warm golden-hour photo"],
  ["film", "a film photograph with grain and vintage colours"], ["vintage", "a retro vintage photo that looks old"],
  ["neon", "a neon night photo with city lights"], ["soft", "a soft pastel photo with gentle colours"],
  ["ethereal", "an ethereal, dreamy photo with haze and light"], ["americana", "an americana road photo under an open sky"],
  ["cinematic", "a cinematic movie still with dramatic composition"], ["bedroom-pop", "a bedroom mirror selfie, casual and personal"],
];
const LIGHT: [string, string][] = [
  ["golden hour", "a photo taken in golden hour sunlight"], ["night", "a photo taken at night under artificial lights"],
  ["soft daylight", "a photo in soft, diffused daylight"], ["hard daylight", "a photo in bright, harsh midday sun"],
  ["rainy grey", "a photo in overcast, rainy grey light"], ["indoor warm", "a photo in warm indoor lamp light"],
];
/** Scene/subject priors: small, deliberate nudges (in score units). */
const PRIORS: Record<string, Partial<Record<Mood, number>>> = {
  sunset: { romantic: .05, dreamy: .04, nostalgic: .03 },
  "city-night": { confident: .04, energetic: .03, melancholic: .02 },
  city: { energetic: .04, confident: .03 },
  beach: { joyful: .04, calm: .03, dreamy: .02 },
  mountains: { calm: .05, dreamy: .03 },
  cafe: { calm: .04, romantic: .02, nostalgic: .02 },
  portrait: { confident: .05, dreamy: .02 },
  rain: { melancholic: .06, calm: .03, nostalgic: .03, joyful: -.05 },
  party: { joyful: .06, energetic: .06, melancholic: -.05, calm: -.04 },
  home: { calm: .04, nostalgic: .03 },
  road: { nostalgic: .04, confident: .03, dreamy: .02 },
  school: { nostalgic: .05, joyful: .03 },
  wedding: { romantic: .06, joyful: .05 },
  garden: { calm: .04, joyful: .03, dreamy: .02 },
  snow: { calm: .04, melancholic: .03, dreamy: .03 },
  food: { joyful: .03, calm: .02 },
  couple: { romantic: .08, joyful: .03 },
  friends: { joyful: .06, energetic: .04, melancholic: -.04 },
  "solo portrait": { confident: .05, romantic: -.04 },
  landscape: { calm: .04, dreamy: .03, confident: -.04 },
  object: { calm: .03, nostalgic: .02, confident: -.04 },
};
type Clf = (image: string, labels: string[]) => Promise<{ label: string; score: number }[]>;
let promise: Promise<Clf> | null = null;
export function preloadLocalVision(onProgress?: (pct: number) => void) {
  if (!promise) {
    promise = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.allowLocalModels = false;
      const clf = await pipeline("zero-shot-image-classification", "Xenova/clip-vit-base-patch32", {
        dtype: "q8",
        progress_callback: (() => {
          let best = 0;
          return (p: { status?: string; progress?: number }) => {
            if (p.status === "progress" && typeof p.progress === "number") {
              best = Math.max(best, Math.round(p.progress));
              onProgress?.(best);
            }
          };
        })(),
      });
      return clf as unknown as Clf;
    })();
    promise.catch(() => { promise = null; });
  }
  return promise;
}
function pick<T extends string>(rows: { label: string; score: number }[], pairs: [T, string][]) {
  const m = new Map(pairs.map(([k, v]) => [v, k]));
  return rows.map(r => ({ key: m.get(r.label) as T, score: r.score })).filter(r => r.key).sort((a, b) => b.score - a.score);
}

export async function localVisionAnalysis(image: string, sig: PhotoSignals, onProgress?: (pct: number) => void): Promise<Analysis> {
  const clf = await preloadLocalVision(onProgress);
  // Sequential: one shared ONNX session — parallel calls queue anyway and
  // can spike memory on Android.
  const sceneRows = await clf(image, SCENES.map(s => s[1]));
  const subjectRows = await clf(image, SUBJECTS.map(s => s[1]));
  const lightRows = await clf(image, LIGHT.map(s => s[1]));
  const aesRows = await clf(image, AESTHETICS.map(s => s[1]));
  const moodRows = await clf(image, Object.values(MOODS).flat());

  const scenes = pick(sceneRows, SCENES), subjects = pick(subjectRows, SUBJECTS);
  const aes = pick(aesRows, AESTHETICS), lights = pick(lightRows, LIGHT);
  const sceneKey = scenes[0]?.key ?? "home";
  const subject = subjects[0]?.key ?? "place";
  const aesthetic = aes[0]?.key ?? "soft";
  const light = lights[0]?.key ?? "soft daylight";

  // Aggregate the three phrasings per mood: 60% best + 40% mean.
  const byMood = new Map<Mood, number[]>();
  for (const r of moodRows) {
    const m = (Object.keys(MOODS) as Mood[]).find(k => MOODS[k].includes(r.label));
    if (m) byMood.set(m, [...(byMood.get(m) ?? []), r.score]);
  }
  const moodScore = new Map<Mood, number>();
  for (const [m, scores] of byMood) {
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    moodScore.set(m, Math.max(...scores) * 0.6 + mean * 0.4);
  }
  // Priors from what is in the frame, weighted by how sure CLIP is.
  const applyPrior = (table: Partial<Record<Mood, number>> | undefined, weight: number) => {
    if (!table) return;
    for (const [m, v] of Object.entries(table)) moodScore.set(m as Mood, (moodScore.get(m as Mood) ?? 0) + (v as number) * weight);
  };
  applyPrior(PRIORS[sceneKey], Math.min(1, (scenes[0]?.score ?? 0) * 3));
  applyPrior(PRIORS[subject], Math.min(1, (subjects[0]?.score ?? 0) * 3));
  if (light === "golden hour") applyPrior({ romantic: .04, dreamy: .03 }, 1);
  if (light === "night") applyPrior({ melancholic: .02, confident: .02 }, 1);
  if (light === "rainy grey") applyPrior({ melancholic: .04, nostalgic: .02 }, 1);
  // Colour evidence: tie-breaker strength only.
  if (sig.warmth > .3 && sig.brightness > .35) applyPrior({ romantic: .02 }, 1);
  if (sig.brightness < .28 && sig.saturation < .4) applyPrior({ melancholic: .02 }, 1);
  if (sig.saturation > .55 && sig.brightness > .55) applyPrior({ joyful: .02, energetic: .015 }, 1);

  const moods = [...moodScore].sort((a, b) => b[1] - a[1]);
  const mood = moods[0][0];
  const undertone = moods[1]?.[0];
  const margin = moods[0][1] - (moods[1]?.[1] ?? 0);
  const confidence = Math.round(Math.min(.97, Math.max(.34, .42 + margin * 3.2)) * 100) / 100;

  const sceneName: Record<string, string> = { sunset: "golden hour", "city-night": "city at night", city: "city street", beach: "by the water", mountains: "mountains / countryside", cafe: "café moment", portrait: "portrait", rain: "rainy moment", party: "celebration", home: "quiet indoor moment", road: "on the road", school: "school days", wedding: "celebration", garden: "in the garden", snow: "winter light", food: "table moment" };
  const baseEnergy: Record<Mood, number> = { energetic: .82, joyful: .68, confident: .64, romantic: .44, nostalgic: .42, dreamy: .34, calm: .29, melancholic: .25 };
  const sceneEnergy: Record<string, number> = { party: .18, city: .1, "city-night": .06, wedding: .1, rain: -.08, home: -.05, mountains: -.04, cafe: -.03 };
  const energy = Math.min(.97, Math.max(.06,
    baseEnergy[mood] + (sceneEnergy[sceneKey] ?? 0)
    + (sig.saturation - .4) * .16 + ((sig.contrast ?? .4) - .4) * .1 + (sig.brightness - .5) * .06));
  const tags = [sceneName[sceneKey], subject, aesthetic, light,
    ...(undertone ? [`${undertone} underneath`] : []),
    sig.warmth > .2 ? "warm tones" : sig.warmth < -.1 ? "cool tones" : "balanced tones"];
  return {
    mood, undertone, scene: sceneName[sceneKey], sceneKey, aesthetic, light,
    emotion: undertone ? `${mood} with ${undertone} underneath` : mood,
    setting: sceneName[sceneKey], subject,
    energy: Math.round(energy * 100) / 100, tags,
    palette: sig.dominantColors.slice(0, 5), source: "vision", confidence,
    reason: confidence < .5
      ? `A close call on your device: ${sceneName[sceneKey]} in ${light}, leaning ${mood}${undertone ? ` with ${undertone} underneath` : ""}. Nudge the mood in Settings if it feels off — songs follow instantly.`
      : `Read on your device: ${subject}, ${sceneName[sceneKey]}, ${light}, ${aesthetic} feel — mostly ${mood}${undertone ? `, with ${undertone} underneath` : ""}. Songs are ranked on that mix, not just colour.`,
  };
}
