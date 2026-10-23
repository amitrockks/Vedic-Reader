import { getLLM } from "./llm/index.js";
import { loadPrompt } from "./prompts.js";
import { ExtractionResultSchema, normalizeExtraction } from "./extraction-schema.js";
import { PLANETS } from "./chart.js";

const schema = {
  type: "object",
  required: ["charts"],
  properties: {
    charts: {
      type: "array",
      items: {
        type: "object",
        required: ["name", "lagnaSign", "houses"],
        properties: {
          name: { type: "string", enum: ["D1", "D9"] },
          lagnaSign: { type: "integer", minimum: 1, maximum: 12 },
          houses: {
            type: "array",
            items: {
              type: "object",
              required: ["house", "printedSign", "planets"],
              properties: {
                house: { type: "integer", minimum: 1, maximum: 12 },
                printedSign: { type: ["integer", "null"], minimum: 1, maximum: 12 },
                planets: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["planet"],
                    properties: {
                      planet: { type: "string", enum: Object.keys(PLANETS) },
                      degree: { type: ["integer", "null"] },
                      retrograde: { type: "boolean" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};

/**
 * Read a chart image with the configured vision model, then normalize and validate in code.
 * If validation fails, retry once, telling the model what the checks found.
 * `llm` can be injected for tests.
 */
export async function extractCharts(base64, mediaType, llm = getLLM("extract")) {
  const system = loadPrompt("extraction.md");
  const image = { base64, mediaType };

  const run = async (extraText) => {
    const raw = await llm.extractJson({
      system,
      image,
      text: "Transcribe every chart in this image." + (extraText ?? ""),
      schema,
      schemaName: "submit_charts",
    });
    return ExtractionResultSchema.parse(raw);
  };

  const evaluate = (raw) => raw.charts.map(normalizeExtraction);

  let results = evaluate(await run());
  const problems = results.flatMap((r) => r.errors.map((e) => `${r.chart.name}: ${e}`));
  if (problems.length) {
    const retry = evaluate(
      await run(`\n\nA previous attempt failed these checks, so re-read the image carefully:\n- ${problems.join("\n- ")}`),
    );
    const retryProblems = retry.reduce((n, r) => n + r.errors.length, 0);
    if (retryProblems <= problems.length) results = retry;
  }
  return results;
}
