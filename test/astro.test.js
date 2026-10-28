import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { siderealPositions, lahiriAyanamsa, meanNode, trueNode, norm360 } from "../lib/astro/ephemeris.js";
import { computeCharts, navamsaSign, signOf } from "../lib/astro/compute-chart.js";
import { localToUtc } from "../lib/astro/time.js";
import { geocode } from "../lib/astro/geocode.js";
import { buildChart, validateChart } from "../lib/chart.js";
import { nakshatraOf } from "../lib/facts.js";

// Reference values from the Swiss Ephemeris (see scripts/generate-reference.py)
const ref = JSON.parse(readFileSync(new URL("./fixtures/ephemeris-reference.json", import.meta.url)));
const gap = (a, b) => {
  const x = Math.abs(a - b) % 360;
  return Math.min(x, 360 - x);
};

test(`positions match the Swiss Ephemeris within 0.02 degrees (${ref.cases.length} birth moments)`, () => {
  for (const c of ref.cases) {
    const date = new Date(c.utc);
    const got = siderealPositions({ date, lat: c.lat, lon: c.lon, nodeType: "mean" });
    const where = `${c.utc} @ ${c.lat},${c.lon}`;
    assert.ok(Math.abs(got.ayanamsa - c.ayanamsa) < 1e-4, `ayanamsa ${where}`);
    for (const [code, want] of Object.entries(c.planets)) {
      assert.ok(gap(got.planets[code].lon, want.lon) < 0.02, `${code} ${where}: ${got.planets[code].lon} vs ${want.lon}`);
      assert.equal(got.planets[code].retrograde, want.retro && code !== "Su" && code !== "Mo", `${code} retrograde ${where}`);
    }
    assert.ok(gap(got.planets.Ra.lon, c.meanNode) < 0.001, `mean node ${where}`);
    assert.ok(gap(got.ascendant, c.ascendant) < 0.02, `ascendant ${where}: ${got.ascendant} vs ${c.ascendant}`);
  }
});

test("true node matches the Swiss Ephemeris within 0.02 degrees and differs from the mean node", () => {
  let maxDiffFromMean = 0;
  for (const c of ref.cases) {
    const date = new Date(c.utc);
    const sidTrue = norm360(trueNode(date) - lahiriAyanamsa(date));
    assert.ok(gap(sidTrue, c.trueNode) < 0.02, `${c.utc}`);
    maxDiffFromMean = Math.max(maxDiffFromMean, gap(trueNode(date), meanNode(date)));
  }
  assert.ok(maxDiffFromMean > 0.5, "true node should wobble away from the mean node");
});

test("Ketu is exactly opposite Rahu", () => {
  const p = siderealPositions({ date: new Date("2001-03-09T10:00:00Z"), lat: 28, lon: 77 }).planets;
  assert.ok(Math.abs(gap(p.Ra.lon, p.Ke.lon) - 180) < 1e-9);
});

test("navamsa signs follow movable / fixed / dual starting points", () => {
  assert.equal(navamsaSign(0), 1); // Aries 0: movable, starts at Aries
  assert.equal(navamsaSign(30), 10); // Taurus 0: fixed, starts at the 9th (Capricorn)
  assert.equal(navamsaSign(60), 7); // Gemini 0: dual, starts at the 5th (Libra)
  assert.equal(navamsaSign(90), 4); // Cancer 0: movable
  assert.equal(navamsaSign(120), 1); // Leo 0: fixed, starts at Aries
  assert.equal(navamsaSign(136), 5); // Leo 16: 5th part is Leo (vargottama range)
  assert.equal(navamsaSign(137), 6); // Leo 17: 6th part is Virgo
  assert.equal(navamsaSign(359.99), 12); // last part of Pisces
  assert.equal(signOf(359.99), 12);
});

test("every computed chart is internally consistent and passes the same validator as image charts", () => {
  for (const c of ref.cases) {
    const out = computeCharts({ date: new Date(c.utc), lat: c.lat, lon: c.lon });
    for (const [name, chart] of [["D1", out.d1], ["D9", out.d9]]) {
      const built = buildChart({ name, ...chart });
      const { errors, warnings } = validateChart(built);
      assert.deepEqual([errors, warnings], [[], []], `${name} ${c.utc}`);
    }
    assert.equal(out.d1.planets.length, 12);
    assert.ok(out.moonLongitude >= 0 && out.moonLongitude < 360);
  }
});

test("details carry sign, degree, minute and nakshatra", () => {
  const out = computeCharts({ date: new Date("2000-01-01T12:00:00Z"), lat: 28.61, lon: 77.21 });
  const sun = out.details.find((d) => d.name === "Sun");
  assert.equal(sun.sign, "Sagittarius"); // Sun is in sidereal Sagittarius on 1 Jan 2000
  assert.ok(sun.degree >= 0 && sun.degree < 30 && sun.minute >= 0 && sun.minute < 60);
  assert.ok(sun.nakshatra && sun.pada >= 1 && sun.pada <= 4);
  assert.equal(out.details[0].name, "Ascendant");
});

test("nakshatra lookup", () => {
  assert.deepEqual(
    (({ name, pada, lordName }) => ({ name, pada, lordName }))(nakshatraOf(78)),
    { name: "Ardra", pada: 4, lordName: "Rahu" },
  );
  assert.equal(nakshatraOf(0).name, "Ashwini");
  assert.equal(nakshatraOf(359.9).name, "Revati");
});

test("local time converts using the zone's historical rules", () => {
  assert.equal(localToUtc({ date: "2000-01-01", time: "12:00", zone: "Asia/Kolkata" }).utc.toISOString(), "2000-01-01T06:30:00.000Z");
  assert.equal(localToUtc({ date: "2020-07-01", time: "12:00", zone: "America/New_York" }).utc.toISOString(), "2020-07-01T16:00:00.000Z");
  // India ran on +06:30 war time in 1943
  assert.equal(localToUtc({ date: "1943-06-01", time: "12:00", zone: "Asia/Kolkata" }).utc.toISOString(), "1943-06-01T05:30:00.000Z");
});

test("bad date, time or zone gives a readable error", () => {
  assert.throws(() => localToUtc({ date: "2000-1-1", time: "12:00", zone: "Asia/Kolkata" }), /date of birth/);
  assert.throws(() => localToUtc({ date: "2000-01-01", time: "7:5", zone: "Asia/Kolkata" }), /HH:MM/);
  assert.throws(() => localToUtc({ date: "2000-01-01", time: "25:00", zone: "Asia/Kolkata" }), /HH:MM/);
  assert.throws(() => localToUtc({ date: "2000-02-31", time: "12:00", zone: "Asia/Kolkata" }), /not valid/);
  assert.throws(() => localToUtc({ date: "2000-01-01", time: "12:00", zone: "Not/AZone" }), /not valid/);
});

test("place search maps the provider response and handles no results", async () => {
  const fake = (body, ok = true) => async () => ({ ok, json: async () => body });
  const places = await geocode(
    "Jaipur",
    fake({ results: [{ name: "Jaipur", admin1: "Rajasthan", country: "India", latitude: 26.9, longitude: 75.8, timezone: "Asia/Kolkata" }] }),
  );
  assert.deepEqual(places, [{ label: "Jaipur, Rajasthan, India", latitude: 26.9, longitude: 75.8, timezone: "Asia/Kolkata" }]);
  assert.deepEqual(await geocode("zzzzqq", fake({})), []);
  assert.deepEqual(await geocode("a", fake({})), []);
  await assert.rejects(() => geocode("Jaipur", fake({}, false)), /unavailable/);
});

test("place search handles 'City, State' by searching the name and using the rest to pick the match", async () => {
  const seen = [];
  const results = [
    { name: "Chennai", admin1: "Tamil Nadu", country: "India", country_code: "IN", latitude: 13.08, longitude: 80.27, timezone: "Asia/Kolkata" },
    { name: "Chennai", admin1: "Somewhere", country: "Elsewhere", country_code: "XX", latitude: 1, longitude: 2, timezone: "Etc/UTC" },
  ];
  const fake = async (url) => (seen.push(url), { ok: true, json: async () => ({ results }) });

  const byState = await geocode("Chennai, Tamil Nadu", fake);
  assert.match(seen[0], /name=Chennai&/); // the comma part is not sent to the service
  assert.deepEqual(byState.map((p) => p.label), ["Chennai, Tamil Nadu, India"]);

  assert.equal((await geocode("Chennai, india", fake)).length, 1); // case-insensitive, matches the country
  assert.equal((await geocode("Chennai", fake)).length, 2); // no qualifier: show every match
  assert.equal((await geocode("Chennai, Atlantis", fake)).length, 2); // nothing matches: still let the user choose
});

test("a birth moment a few seconds from a D9 boundary is flagged; one far from it is not", () => {
  const lat = 28.61, lon = 77.21;
  const base = new Date("2000-01-01T00:00:00Z").getTime();
  const at = (sec) => computeCharts({ date: new Date(base + sec * 1000), lat, lon });
  // find the first second where the D9 lagna changes
  let s = 0;
  while (at(s).d9.lagnaSign === at(0).d9.lagnaSign) s += 30;
  const edge = at(s - 20); // just before the change
  const flagged = edge.closeCalls.find((c) => c.body === "The ascendant");
  assert.ok(flagged && flagged.minutes < 1, JSON.stringify(edge.closeCalls));
  assert.match(flagged.message, /D9|sign/);
  // a time 8+ minutes from any boundary has no ascendant warning
  const far = Array.from({ length: 200 }, (_, i) => at(i * 400)).find((r) => !r.closeCalls.some((c) => c.body === "The ascendant"));
  assert.ok(far);
});

test("seconds are accepted and change the instant; bad seconds are rejected", () => {
  const a = localToUtc({ date: "2000-01-01", time: "12:00", zone: "Asia/Kolkata" }).utc.getTime();
  const b = localToUtc({ date: "2000-01-01", time: "12:00:37", zone: "Asia/Kolkata" }).utc.getTime();
  assert.equal(b - a, 37000);
  assert.throws(() => localToUtc({ date: "2000-01-01", time: "12:00:61", zone: "Asia/Kolkata" }), /HH:MM/);
});
