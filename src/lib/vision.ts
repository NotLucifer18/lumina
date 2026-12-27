import type { Analysis, Mood, PhotoSignals } from "./types";

const MOODS: Mood[] = ["calm","joyful","melancholic","energetic","romantic","dreamy","nostalgic","confident"];

/**
 * Real vision, free tiers only (no card):
 * 1. Vaaya Gemma 4 26B (`google/gemma-4-26b-a4b-it:free`) — image input,
 *    200k tokens/day shared free allowance, OpenAI-compatible.
 *    Set VAAYA_API_KEY (server-side only, e.g. in Vercel env vars).
 * 2. Google Gemini free tier (AI Studio key, no card) as a second option.
 *    Set GEMINI_API_KEY; model via GEMINI_MODEL.
 * Returns null when no key is configured or the call fails, so the
 * colour-signal heuristic in analyze.ts takes over.
 */
export async function visionAnalysis(
  imageDataUrl: string,
  signals: PhotoSignals,
): Promise<Analysis | null> {
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(imageDataUrl)) return null;
  if (imageDataUrl.length > 900_000) return null; // client downscales; Vaaya request cap ~512KB

  const providers = [
    process.env.VAAYA_API_KEY && {
      url: "https://vaaya.ai/api/llm/v1/chat/completions",
      key: process.env.VAAYA_API_KEY,
      model: process.env.VAAYA_MODEL || "google/gemma-4-26b-a4b-it:free",
    },
    process.env.GEMINI_API_KEY && {
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      key: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    },
    process.env.VISION_API_KEY && process.env.VISION_API_URL && {
      url: process.env.VISION_API_URL,
      key: process.env.VISION_API_KEY,
      model: process.env.VISION_MODEL || "google/gemma-4-26b-a4b-it:free",
    },
  ].filter(Boolean) as { url: string; key: string; model: string }[];

  const prompt = `Look at this photo and judge what song should play under it on a story/reel.
Reply with ONLY a JSON object, no markdown:
{"mood":"calm|joyful|melancholic|energetic|romantic|dreamy|nostalgic|confident","scene":"2-5 words","sceneKey":"sunset|city-night|city|beach|mountains|cafe|portrait|rain|party|home|road|school|wedding|garden|snow|food","undertone":"second mood, same list","emotion":"primary plus undertone","aesthetic":"soft-dark|golden|film|vintage|neon|soft|ethereal|americana|cinematic|bedroom-pop","light":"golden hour|night|soft daylight|hard daylight|rainy grey|indoor warm","subject":"who/what, no identification","eraFeel":"classic|2000s|2010s|recent","energy":0.0-1.0,"tags":["4-6 tags"],"reason":"one plain sentence"}
Judge the subject, expression, setting and light — not just colours. A solo portrait is rarely romantic; a dark party is not melancholic; warm light alone does not make a photo romantic. Energy is how loud the song should feel, 0.1 for a quiet room to 0.9 for a celebration. Do not identify people.`;

  for (const p of providers) {
    try {
      const res = await fetch(p.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.key}` },
        body: JSON.stringify({
          model: p.model,
          max_tokens: 300,
          temperature: 0.4,
          messages: [{
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: imageDataUrl } },
            ],
          }],
        }),
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const text: string = data?.choices?.[0]?.message?.content ?? "";
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) continue;
      const j = JSON.parse(match[0]);
      if (!MOODS.includes(j.mood)) continue;
      return {
        mood: j.mood,
        scene: String(j.scene || "this moment").slice(0, 60),
        energy: Math.min(1, Math.max(0.05, Number(j.energy) || 0.5)),
        sceneKey: String(j.sceneKey || ""), undertone: MOODS.includes(j.undertone) ? j.undertone : undefined, emotion: String(j.emotion || j.mood), aesthetic: String(j.aesthetic || "soft"),
        light: String(j.light || ""), subject: String(j.subject || ""), eraFeel: j.eraFeel,
        tags: Array.isArray(j.tags) ? j.tags.map(String).slice(0, 6) : [j.mood],
        reason: String(j.reason || "").slice(0, 240),
        palette: signals.dominantColors.slice(0, 5),
        source: "vision",
      };
    } catch {
      continue; // try next provider, then heuristic fallback
    }
  }
  return null;
}
