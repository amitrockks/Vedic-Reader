import { getLLM, streamToResponse } from "./llm/index.js";
import { loadPrompt } from "./prompts.js";
import { buildChartContext } from "./context.js";

export const FIRST_MESSAGE = "Please give me the full reading of my chart.";

/** Stream a reply grounded in the confirmed chart. `messages` must start with a user turn. */
export function streamReading(input, messages, llm = getLLM("read")) {
  const context = buildChartContext(input);
  const chunks = llm.streamText({
    // The last block holds this user's chart, so providers that support prompt caching cache it.
    system: [loadPrompt("interpretation.md"), `Here is this person's confirmed chart data.\n\n${context}`],
    messages,
    maxTokens: 8000,
  });
  return streamToResponse(chunks);
}

export function errorResponse(err) {
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  // Only our own validation/config errors are shown; provider errors (bad key, quota) stay in the server log.
  const show = Boolean(err.expose);
  const message = show ? err.message : "Something went wrong. Please try again.";
  if (!show) console.error(err);
  return Response.json({ error: message }, { status });
}
