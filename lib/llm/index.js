import * as anthropic from "./anthropic.js";
import * as gemini from "./gemini.js";
import * as stub from "./stub.js";
import { configError } from "./errors.js";

const providers = { anthropic, gemini, ...(process.env.NODE_ENV === "production" ? {} : { stub }) };

/**
 * Pick the model for a job. `role` is "extract" (read the chart image) or "read" (write the reading).
 * Provider: EXTRACT_PROVIDER / READ_PROVIDER, falling back to MODEL_PROVIDER, then "anthropic".
 * Model: EXTRACT_MODEL / READ_MODEL, falling back to that provider's default.
 */
export function getLLM(role, env = process.env) {
  const R = role.toUpperCase();
  const name = (env[`${R}_PROVIDER`] || env.MODEL_PROVIDER || "anthropic").toLowerCase();
  const provider = providers[name];
  if (!provider) throw configError(`Unknown provider "${name}". Use one of: ${Object.keys(providers).join(", ")}.`);
  const model = env[`${R}_MODEL`] || provider.defaultModels[role];
  return {
    provider: name,
    model,
    extractJson: (args) => provider.extractJson({ model, ...args }),
    streamText: (args) => provider.streamText({ model, ...args }),
  };
}

/** Turn an async iterable of text chunks into a streaming HTTP response. */
export function streamToResponse(iterable, extraHeaders = {}, onError) {
  const encoder = new TextEncoder();
  const it = iterable[Symbol.asyncIterator]();
  const body = new ReadableStream({
    async pull(controller) {
      try {
        const { value, done } = await it.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(value));
      } catch (err) {
        console.error(err);
        try { await onError?.(err); } catch {}
        controller.enqueue(encoder.encode("\n\n[The reading was interrupted. Please try again.]"));
        controller.close();
      }
    },
    async cancel() {
      await it.return?.();
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders } });
}
