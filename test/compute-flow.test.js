import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCharts } from "../lib/astro/compute-chart.js";
import { localToUtc } from "../lib/astro/time.js";
import { ReadingInput, buildChartContext } from "../lib/context.js";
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
    assert.match((await res.json()).error, /date|time|place/i);
  }
  const res = await call({ date: "1995-02-31", time: "08:20", place });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /not valid/);
});
