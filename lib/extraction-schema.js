import { z } from "zod";
import { PLANETS, buildChart, validateChart, inferLagna } from "./chart.js";

const planetCodes = Object.keys(PLANETS);

export const ExtractedChartSchema = z.object({
  name: z.enum(["D1", "D9"]),
  lagnaSign: z.number().int().min(1).max(12),
  houses: z
    .array(
      z.object({
        house: z.number().int().min(1).max(12),
        // The plain number printed inside that cell (null if you cannot read it)
        printedSign: z.number().int().min(1).max(12).nullable(),
        planets: z.array(
          z.object({
            planet: z.enum(planetCodes),
            degree: z.number().int().min(0).max(29).nullable().optional(),
            retrograde: z.boolean().optional(),
          }),
        ),
      }),
    )
    .length(12),
});

export const ExtractionResultSchema = z.object({
  charts: z.array(ExtractedChartSchema).min(1).max(2),
});

/** Turn the model's raw extraction into a normalized, validated chart. */
export function normalizeExtraction(extracted) {
  const planets = extracted.houses.flatMap((h) =>
    h.planets.map((p) => ({ ...p, house: h.house })),
  );
  const chart = buildChart({ name: extracted.name, lagnaSign: extracted.lagnaSign, planets });
  const printedSigns = extracted.houses.map(({ house, printedSign }) => ({ house, printedSign }));
  const { errors, warnings } = validateChart(chart, { printedSigns });
  return { chart, errors, warnings, inferredLagna: inferLagna(printedSigns) };
}
