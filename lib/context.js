import { z } from "zod";
import { PLANETS, buildChart, validateChart } from "./chart.js";
import { computeFacts, moonLongitude, vimshottari, currentPeriods, nakshatraOf } from "./facts.js";
import { describeLongitude, navamsaSign, signOf } from "./astro/compute-chart.js";

const ChartInput = z.object({
  lagnaSign: z.number().int().min(1).max(12),
  planets: z
    .array(
      z.object({
        planet: z.enum(Object.keys(PLANETS)),
        house: z.number().int().min(1).max(12),
        degree: z.number().int().min(0).max(29).nullable().optional(),
        retrograde: z.boolean().optional(),
      }),
    )
    .max(12),
});

export const ReadingInput = z.object({
  d1: ChartInput,
  d9: ChartInput,
  birth: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().max(10).optional().default(""),
    place: z.string().max(120).optional().default(""),
    // Exact birth instant (UTC), present when the chart was computed from birth data
    utc: z.string().datetime().optional(),
  }),
  // Optional. Changes which planets indicate the spouse in the marriage analysis.
  gender: z.enum(["male", "female", "unspecified"]).optional(),
  // Exact sidereal longitudes (planet code or "Asc" -> degrees), present when computed from birth data
  positions: z.record(z.string(), z.number().min(0).lt(360)).optional(),
});

/** True if the exact longitudes put every planet (and the ascendant) in the same signs as the D1 and D9 charts. */
export function positionsMatchCharts(positions, d1, d9) {
  if (positions.Asc == null || signOf(positions.Asc) !== d1.lagnaSign || navamsaSign(positions.Asc) !== d9.lagnaSign) return false;
  return Object.values(d1.byPlanet).every((p) => {
    const lon = positions[p.planet];
    return lon != null && signOf(lon) === p.sign && navamsaSign(lon) === d9.byPlanet[p.planet]?.sign;
  });
}

const fmt = (d) => d.toISOString().slice(0, 10);

/**
 * Rebuild everything server-side from the confirmed placements. The client's
 * derived values are never trusted. Returns the text block the model reads.
 */
export function buildChartContext(input) {
  const d1 = buildChart({ name: "D1", ...input.d1 });
  const d9 = buildChart({ name: "D9", ...input.d9 });
  const problems = [...validateChart(d1).errors, ...validateChart(d9).errors];
  if (problems.length) {
    const err = new Error(problems.join(" "));
    err.status = 422;
    err.expose = true;
    throw err;
  }

  const facts = computeFacts(d1, d9);
  const table = (c) =>
    c.houses.map((h) => ({
      house: h.house,
      sign: h.signName,
      planets: h.planets.map((p) => `${p.name}${p.degree != null ? ` ${p.degree}°` : ""}${p.retrograde ? " (retrograde)" : ""}`),
    }));

  // Exact positions are only trusted if they agree with the chart being read (same sign in D1 and D9).
  const exact = input.positions && positionsMatchCharts(input.positions, d1, d9) ? input.positions : null;

  let dasha = "Not available (the Moon's degree was not provided).";
  const lon = exact?.Mo ?? moonLongitude(d1);
  if (lon != null) {
    const birthDate = exact && input.birth.utc ? new Date(input.birth.utc) : new Date(`${input.birth.date}T12:00:00Z`);
    const { periods } = vimshottari(lon, birthDate);
    const cur = currentPeriods(periods);
    dasha = JSON.stringify(
      {
        accuracy: exact
          ? "Computed from the exact Moon longitude and birth moment; accurate to about a day."
          : "Approximate (chart gave whole degrees only); treat dates as windows of several months.",
        moonLongitudeSidereal: Number(lon.toFixed(exact ? 4 : 2)),
        moonNakshatra: (({ name, pada, lordName }) => ({ name, pada, lord: lordName }))(nakshatraOf(lon)),
        mahadashas: periods.map((p) => ({ lord: p.name, from: fmt(p.start), to: fmt(p.end) })),
        current: cur && {
          mahadasha: `${cur.mahadasha.name} (${fmt(cur.mahadasha.start)} to ${fmt(cur.mahadasha.end)})`,
          antardasha: cur.antardasha && `${cur.antardasha.name} (${fmt(cur.antardasha.start)} to ${fmt(cur.antardasha.end)})`,
          next: cur.nextMahadasha && `${cur.nextMahadasha.name} from ${fmt(cur.nextMahadasha.start)}`,
        },
      },
      null,
      1,
    );
  }

  const exactBlock = exact
    ? [
        `<exact_positions note="Sidereal (Lahiri), computed from the birth moment and place. Use these for degrees and nakshatras.">\n${JSON.stringify(
          [
            describeLongitude("Ascendant", exact.Asc),
            ...d1.houses.flatMap((h) => h.planets).map((p) => describeLongitude(p.name, exact[p.planet], p.retrograde)),
          ],
          null,
          1,
        )}\n</exact_positions>`,
      ]
    : [];

  const genderText = { male: "male", female: "female" }[input.gender] ?? "not given";

  return [
    `<person gender="${genderText}" />`,
    `<birth>date ${input.birth.date}, time ${input.birth.time || "unknown"}, place ${input.birth.place || "unknown"}. Today is ${fmt(new Date())}.</birth>`,
    `<d1_lagna_chart lagna="${d1.lagnaSignName}">\n${JSON.stringify(table(d1), null, 1)}\n</d1_lagna_chart>`,
    `<d9_navamsa_chart lagna="${d9.lagnaSignName}">\n${JSON.stringify(table(d9), null, 1)}\n</d9_navamsa_chart>`,
    `<computed_facts>\n${JSON.stringify(facts, null, 1)}\n</computed_facts>`,
    `<vimshottari_dasha>\n${dasha}\n</vimshottari_dasha>`,
    ...exactBlock,
  ].join("\n\n");
}
