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

export async function* streamText({ model, system, messages, maxTokens = 8000 }) {
  const stream = await getClient().models.generateContentStream({
    model,
    contents: toGeminiContents(messages),
    config: {
      systemInstruction: system.join("\n\n"),
      maxOutputTokens: maxTokens * 2,
    },
  });
  for await (const chunk of stream) {
    if (chunk.text) yield chunk.text;
  }
}
