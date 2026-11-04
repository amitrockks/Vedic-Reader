import { getLLM, streamToResponse } from "./llm/index.js";
import { loadPrompt } from "./prompts.js";
import { buildChartContext } from "./context.js";
import { createHash } from "node:crypto";
import { cacheKey, getCache } from "./cache.js";

export const FIRST_MESSAGE = "Please give me the full reading of my chart.";

// The full reading is written as separate requests that run at the same time, so it finishes in
// roughly the time of the longest part instead of the sum of all of them.
export const READING_SECTIONS = [
  "Chart signature",
  "D1 analysis",
  "D9 analysis",
  "Career and finance",
  "Marriage and relationships",
  "Health tendencies",
  "Dasha and timing",
  "Spiritual and karmic themes",
  "Remedies",
  "Synthesis",
];
export const READING_PARTS = [[1, 2], [3, 4, 5], [6, 7, 8], [9, 10]]; // section numbers per part

export function partInstruction(part) {
  const nums = READING_PARTS[part - 1];
  if (!nums) throw new Error(`Unknown reading part ${part}`);
  const list = nums.map((n) => `"## ${n}. ${READING_SECTIONS[n - 1]}"`).join(", ");
  return [
    `This request is one part of the full reading, written in parallel with other parts by separate requests.`,
    `Write ONLY these sections, in order, each starting with exactly this heading line: ${list}.`,
    `Do not write a greeting, an introduction, a conclusion, a summary of other sections, or any other heading at the top level.`,
    `Use "###" for any sub-headings. Keep to the section depth described in your instructions, and base everything on the chart data above.`,
  ].join("\n");
}

// Changes whenever the interpretation prompt or the part instruction changes
const promptVersion = (part) =>
  createHash("sha256").update(loadPrompt("interpretation.md")).update(part ? partInstruction(part) : "").digest("hex").slice(0, 12);

/**
 * Stream a reply grounded in the confirmed chart. `messages` must start with a user turn.
 * With `part` (1-4), write only that part of the full reading.
 */
export async function streamReading(input, messages, llm = getLLM("read"), part, { cache = getCache(), fresh = false } = {}) {
  // Same chart, same conversation, same part: reuse the saved answer (instant, no AI request).
  // The key also changes whenever the prompt changes, so old wording is never served after an edit
  const key = createHash("sha256").update(cacheKey(input, messages, part)).update(promptVersion(part)).digest("hex");
  if (!fresh) {
    const hit = cache.get(key);
    if (hit) {
      return new Response(hit, {
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Cache": "hit" },
      });
    }
  }
  const context = buildChartContext(input);
  const system = [loadPrompt("interpretation.md"), `Here is this person's confirmed chart data.\n\n${context}`];
  if (part) system.push(partInstruction(part));
  const chunks = llm.streamText({
    // The chart block is the same for every part, so providers that support prompt caching can reuse it.
    system,
    messages,
    maxTokens: part ? 4000 : 8000,
  });
  // Wait for the first chunk before answering, so a failure to start (Google busy, bad key) becomes a
  // proper error response the page can show and retry, instead of a 200 with an "interrupted" note.
  const it = chunks[Symbol.asyncIterator]();
  const first = await it.next();
  return streamToResponse(
    (async function* () {
      if (first.done) return;
      let text = first.value;
      yield first.value;
      for (let step = await it.next(); !step.done; step = await it.next()) {
        text += step.value;
        yield step.value;
      }
      // Reached only when the whole answer arrived; an interrupted answer is never saved.
      cache.set(key, text);
    })(),
    { "X-Cache": "miss" },
  );
}

// export function errorResponse(err) {
//   const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
//   // Only our own validation/config errors are shown; provider errors (bad key, quota) stay in the server log.
//   const show = Boolean(err.expose);
//   const busy = err.status === 503 || err.status === 429;
//   const message = show
//     ? err.message
//     : busy
//       ? "The AI service is busy right now. Please try again in a minute."
//       : "Something went wrong. Please try again.";
//   if (!show) console.error(err);
//   return Response.json({ error: message }, { status });
// }

export function errorResponse(err) {
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  // Only our own validation/config errors are shown; provider errors (bad key, quota) stay in the server log.
  const show = Boolean(err.expose);
  const busy = err.status === 503 || err.status === 429;
  const quota = err.quota === "day";
  const message = show
      ? err.message
      : quota
          ? "The AI service has reached its daily limit. Please try again later today."
          : busy
              ? "The AI service is busy right now. Please try again in a minute."
              : "Something went wrong. Please try again.";
  if (!show) console.error(err);
  return Response.json({ error: message, ...(quota ? { code: "quota" } : {}) }, { status });
}
