import { GoogleGenAI } from "@google/genai";
import { configError } from "./errors.js";

// Check https://ai.google.dev/gemini-api/docs/models for current IDs and override with
// EXTRACT_MODEL / READ_MODEL in .env.local if these have changed.
export const defaultModels = { extract: "gemini-3.8-flash", read: "gemini-3.8-flash" };

let client;
function getClient() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) throw configError("GEMINI_API_KEY is not set. Add it to .env.local.");
  return (client ??= new GoogleGenAI({ apiKey }));
}

/** Gemini calls the assistant role "model". */
export function toGeminiContents(messages) {
  return messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));
}

export async function extractJson({ model, system, image, text, schema }) {
  const res = await getClient().models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [{ inlineData: { mimeType: image.mediaType, data: image.base64 } }, { text }],
      },
    ],
    config: {
      systemInstruction: system,
      responseMimeType: "application/json",
      responseJsonSchema: schema,
      temperature: 0,
      // Thinking models count their reasoning toward this limit, so leave generous room.
      maxOutputTokens: 16000,
    },
  });
  if (!res.text) throw new Error("The model did not return structured data.");
  return JSON.parse(res.text);
}

const RETRYABLE = new Set([429, 500, 503]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** A 429 is either "too many requests this minute" (wait and retry) or "daily limit used up" (retrying only wastes calls). */
export const isDailyQuota = (err) => err?.status === 429 && /per ?day|daily|free_tier_requests/i.test(String(err?.message ?? ""));

/** How long Google asked us to wait, from its error text ("retryDelay":"23s" or "retry in 23.4s"), in ms. */
export function suggestedDelayMs(err) {
  const m = String(err?.message ?? "").match(/retryDelay"?\s*[:=]\s*"?(\d+(?:\.\d+)?)s|retry in (\d+(?:\.\d+)?)s/i);
  return m ? Math.ceil(Number(m[1] ?? m[2]) * 1000) : null;
}

/**
 * Start a stream and wait for its first chunk, retrying when Google is busy (503 high demand, 429, 500).
 * Retrying is safe because nothing has been shown to the user yet. The last attempt uses
 * GEMINI_FALLBACK_MODEL if it is set. Once the first chunk arrives, errors are not retried.
 * A used-up daily quota is not retried at all, and a per-minute 429 waits as long as Google asks (up to 20 s).
 */
export async function openWithRetry(open, { model, fallbackModel, delays = [2000, 5000, 10000], sleep = wait } = {}) {
  for (let attempt = 0; ; attempt++) {
    const finalAttempt = attempt >= delays.length;
    try {
      const it = (await open(finalAttempt && fallbackModel ? fallbackModel : model))[Symbol.asyncIterator]();
      return { it, first: await it.next() };
    } catch (err) {
      if (isDailyQuota(err)) {
        err.quota = "day";
        throw err;
      }
      if (finalAttempt || !RETRYABLE.has(err?.status)) throw err;
      const asked = err.status === 429 ? suggestedDelayMs(err) : null;
      await sleep(asked != null ? Math.min(asked + 500, 20000) : delays[attempt] * (0.75 + Math.random() * 0.5));
    }
  }
}

export async function* streamText({ model, system, messages, maxTokens = 8000 }) {
  const { it, first } = await openWithRetry(
    (m) =>
      getClient().models.generateContentStream({
        model: m,
        contents: toGeminiContents(messages),
        config: {
          systemInstruction: system.join("\n\n"),
          maxOutputTokens: maxTokens * 2,
        },
      }),
    { model, fallbackModel: process.env.GEMINI_FALLBACK_MODEL },
  );
  let step = first;
  while (!step.done) {
    if (step.value.text) yield step.value.text;
    step = await it.next();
  }
}
