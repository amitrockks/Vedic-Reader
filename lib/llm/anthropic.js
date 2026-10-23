import Anthropic from "@anthropic-ai/sdk";
import { configError } from "./errors.js";

export const defaultModels = { extract: "claude-sonnet-5-5", read: "claude-sonnet-5-5" };

let client;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) throw configError("ANTHROPIC_API_KEY is not set. Add it to .env.local.");
  return (client ??= new Anthropic());
}

/**
 * Read an image and return structured JSON matching `schema`.
 * Uses forced tool-calling, which is how Claude returns schema-shaped output.
 */
export async function extractJson({ model, system, image, text, schema, schemaName }) {
  const res = await getClient().messages.create({
    model,
    max_tokens: 4000,
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    tools: [{ name: schemaName, description: "Submit the result.", input_schema: schema }],
    tool_choice: { type: "tool", name: schemaName },
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.base64 } },
          { type: "text", text },
        ],
      },
    ],
  });
  const block = res.content.find((b) => b.type === "tool_use");
  if (!block) throw new Error("The model did not return structured data.");
  return block.input;
}

/**
 * Stream a chat reply as plain-text chunks.
 * `system` is an array of strings; the last one is cached (it holds this user's chart).
 */
export async function* streamText({ model, system, messages, maxTokens = 8000 }) {
  const stream = getClient().messages.stream({
    model,
    max_tokens: maxTokens,
    system: system.map((text, i) => ({
      type: "text",
      text,
      ...(i === system.length - 1 ? { cache_control: { type: "ephemeral" } } : {}),
    })),
    messages,
  });
  let finished = false;
  try {
    for await (const ev of stream) {
      if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield ev.delta.text;
    }
    finished = true;
  } finally {
    if (!finished) stream.abort();
  }
}
