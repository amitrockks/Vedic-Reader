import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ReadingInput, buildChartContext } from "../lib/context.js";
import { ExtractionResultSchema, normalizeExtraction } from "../lib/extraction-schema.js";

const fx = JSON.parse(readFileSync(new URL("./fixtures/sample.json", import.meta.url)));
const pick = (c) => ({ lagnaSign: c.lagnaSign, planets: c.planets });

// What the vision model would return for the sample screenshot
const fakeExtraction = (mutate) => ({
  charts: ["D1", "D9"].map((n) => {
    const f = fx[n];
    const houses = Array.from({ length: 12 }, (_, i) => ({
      house: i + 1,
      printedSign: f.printedSigns[i],
      planets: f.planets
        .filter((p) => p.house === i + 1)
        .map(({ planet, degree, retrograde }) => ({ planet, degree: degree ?? null, retrograde: Boolean(retrograde) })),
    }));
    return mutate ? mutate({ name: n, lagnaSign: f.lagnaSign, houses }) : { name: n, lagnaSign: f.lagnaSign, houses };
  }),
});

test("a correct extraction passes the schema and every check", () => {
  const parsed = ExtractionResultSchema.parse(fakeExtraction());
  for (const c of parsed.charts) {
    const r = normalizeExtraction(c);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.warnings, []);
    assert.equal(r.inferredLagna.lagnaSign, c.lagnaSign);
  }
});

test("a misread lagna is caught even though the model reported it confidently", () => {
  const parsed = ExtractionResultSchema.parse(fakeExtraction((c) => (c.name === "D1" ? { ...c, lagnaSign: 4 } : c)));
  const r = normalizeExtraction(parsed.charts[0]);
  assert.ok(r.errors.some((e) => e.includes("imply 3")));
});

test("a dropped planet is caught", () => {
  const parsed = ExtractionResultSchema.parse(
    fakeExtraction((c) => ({ ...c, houses: c.houses.map((h) => ({ ...h, planets: h.planets.filter((p) => p.planet !== "Ju") })) })),
  );
  assert.ok(normalizeExtraction(parsed.charts[0]).errors.some((e) => e.includes("Jupiter")));
});

test("chart context contains computed facts and dasha for the model", () => {
  const input = ReadingInput.parse({ d1: pick(fx.D1), d9: pick(fx.D9), birth: { date: "1995-01-01", time: "10:30", place: "Delhi" } });
  const ctx = buildChartContext(input);
  assert.match(ctx, /<d1_lagna_chart lagna="Gemini">/);
  assert.match(ctx, /<d9_navamsa_chart lagna="Sagittarius">/);
  assert.match(ctx, /"vargottama": true/);
  assert.match(ctx, /"mahadasha":/);
});

test("an invalid chart never reaches the model", () => {
  const bad = pick(fx.D1);
  bad.planets = bad.planets.filter((p) => p.planet !== "Su");
  const input = ReadingInput.parse({ d1: bad, d9: pick(fx.D9), birth: { date: "1995-01-01" } });
  assert.throws(() => buildChartContext(input), /Sun/);
});
