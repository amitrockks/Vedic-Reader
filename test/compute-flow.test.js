import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCharts } from "../lib/astro/compute-chart.js";
import { localToUtc } from "../lib/astro/time.js";
import { ReadingInput, buildChartContext } from "../lib/context.js";
import { loadPrompt } from "../lib/prompts.js";
import { POST as computePost } from "../app/api/compute/route.js";

// A made-up birth: 17 May 1995, 08:20 in Jaipur
const place = { label: "Jaipur, Rajasthan, India", latitude: 26.91, longitude: 75.79, timezone: "Asia/Kolkata" };
const { utc } = localToUtc({ date: "1995-05-17", time: "08:20", zone: place.timezone });
const out = computeCharts({ date: utc, lat: place.latitude, lon: place.longitude });
const input = (over = {}) =>
  ReadingInput.parse({
    d1: out.d1, d9: out.d9,
    birth: { date: "1995-05-17", time: "08:20", place: place.label, utc: utc.toISOString() },
    positions: out.positions, ...over,
  });

test("computed charts feed the reading with exact positions and a precise dasha", () => {
  const ctx = buildChartContext(input());
  assert.match(ctx, /<exact_positions/);
  assert.match(ctx, /accurate to about a day/);
  assert.match(ctx, /"nakshatra":/);
});

test("without exact positions the dasha is labelled approximate", () => {
  const ctx = buildChartContext(input({ positions: undefined }));
  assert.doesNotMatch(ctx, /<exact_positions/);
  assert.match(ctx, /Approximate/);
});

test("positions that disagree with the chart are ignored rather than trusted", () => {
  const moved = { ...out.positions, Mo: (out.positions.Mo + 40) % 360 };
  const ctx = buildChartContext(input({ positions: moved }));
  assert.doesNotMatch(ctx, /<exact_positions/);
});

const call = (body) => computePost(new Request("http://x/api/compute", { method: "POST", body: JSON.stringify(body) }));

test("/api/compute returns both charts and the birth instant", async () => {
  const res = await call({ date: "1995-05-17", time: "08:20", place });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.birth.utc, utc.toISOString());
  assert.equal(data.birth.offset, "+05:30");
  assert.equal(data.d1.planets.length, 12);
  assert.equal(data.d1.lagnaSign, out.d1.lagnaSign);
});

test("/api/compute rejects bad input with a readable message", async () => {
  for (const bad of [
    { date: "1995-05-17", time: "8:20", place },
    { date: "1995-05-17", time: "08:20", place: { ...place, timezone: "Nope/Nope" } },
    { date: "1995-05-17", time: "08:20", place: { ...place, latitude: 80 } },
  ]) {
    const res = await call(bad);
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /date|time|place|degrees/i);
  }
  const res = await call({ date: "1995-02-31", time: "08:20", place });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /not valid/);
});

test("southern Indian and southern-hemisphere places work (they are far inside the latitude limit)", async () => {
  const places = [
    { label: "Kanyakumari", latitude: 8.08, longitude: 77.55, timezone: "Asia/Kolkata" },
    { label: "Chennai", latitude: 13.08, longitude: 80.27, timezone: "Asia/Kolkata" },
    { label: "Thiruvananthapuram", latitude: 8.52, longitude: 76.94, timezone: "Asia/Kolkata" },
    { label: "Sydney", latitude: -33.87, longitude: 151.21, timezone: "Australia/Sydney" },
  ];
  for (const p of places) {
    const res = await call({ date: "1995-05-17", time: "08:20", place: p });
    assert.equal(res.status, 200, p.label);
    const data = await res.json();
    assert.equal(data.d1.planets.length, 12, p.label);
  }
});

test("places beyond 66 degrees and bad time zones get specific messages", async () => {
  let res = await call({ date: "1995-05-17", time: "08:20", place: { ...place, latitude: 70 } });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /66 degrees/);

  res = await call({ date: "1995-05-17", time: "08:20", place: { ...place, timezone: "Nope/Nope" } });
  assert.match((await res.json()).error, /time zone/i);

  res = await call({ date: "1995-05-17", time: "8:20", place });
  assert.match((await res.json()).error, /24-hour time/);
});

test("gender is passed to the reading, defaults to 'not given', and rejects other values", () => {
  assert.match(buildChartContext(input({ gender: "female" })), /<person gender="female" \/>/);
  assert.match(buildChartContext(input({ gender: "male" })), /<person gender="male" \/>/);
  assert.match(buildChartContext(input({ gender: "unspecified" })), /<person gender="not given" \/>/);
  assert.match(buildChartContext(input()), /<person gender="not given" \/>/);
  assert.equal(ReadingInput.safeParse({ ...input(), gender: "<script>" }).success, false);
});

test("the interpretation prompt explains how gender changes the marriage analysis", () => {
  const prompt = loadPrompt("interpretation.md");
  assert.match(prompt, /for a man, Venus/);
  assert.match(prompt, /for a woman, Jupiter/);
  assert.match(prompt, /not given/);
});
