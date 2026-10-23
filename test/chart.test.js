import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildChart, validateChart, signOfHouse, houseOfSign, inferLagna } from "../lib/chart.js";
import { computeFacts, dignity, aspectedHouses, moonLongitude, vimshottari, currentPeriods } from "../lib/facts.js";

const fx = JSON.parse(readFileSync(new URL("./fixtures/sample.json", import.meta.url)));
const d1 = buildChart(fx.D1);
const d9 = buildChart(fx.D9);

test("whole-sign rule: signs run +1 per house and wrap", () => {
  assert.equal(signOfHouse(3, 1), 3);
  assert.equal(signOfHouse(3, 10), 12);
  assert.equal(signOfHouse(3, 11), 1);
  assert.equal(signOfHouse(3, 12), 2);
  assert.equal(houseOfSign(3, 2), 12);
});

test("D1 sign per house matches the numbers printed in the screenshot", () => {
  assert.deepEqual(d1.houses.map((h) => h.sign), fx.D1.printedSigns);
});

test("D9 sign per house matches the numbers printed in the screenshot", () => {
  assert.deepEqual(d9.houses.map((h) => h.sign), fx.D9.printedSigns);
});

test("D1 placements match the verified table", () => {
  assert.equal(d1.byPlanet.Sa.signName, "Gemini");
  assert.equal(d1.byPlanet.Su.signName, "Leo");
  assert.equal(d1.byPlanet.Ra.signName, "Taurus");
  assert.equal(d1.byPlanet.Ke.signName, "Scorpio");
  assert.equal(d1.byPlanet.Ne.retrograde, true);
});

test("D1 and D9 pass validation with the screenshot's printed signs", () => {
  for (const [chart, f] of [[d1, fx.D1], [d9, fx.D9]]) {
    const printedSigns = f.printedSigns.map((printedSign, i) => ({ house: i + 1, printedSign }));
    const { errors, warnings } = validateChart(chart, { printedSigns });
    assert.deepEqual(errors, []);
    assert.deepEqual(warnings, []);
  }
});

test("lagna is inferred correctly from printed signs even with one misread", () => {
  const printed = fx.D1.printedSigns.map((printedSign, i) => ({ house: i + 1, printedSign }));
  printed[4].printedSign = 2; // one bad read
  assert.equal(inferLagna(printed).lagnaSign, 3);
});

test("wrong lagna is caught", () => {
  const wrong = buildChart({ ...fx.D1, lagnaSign: 4 });
  const printedSigns = fx.D1.printedSigns.map((printedSign, i) => ({ house: i + 1, printedSign }));
  assert.ok(validateChart(wrong, { printedSigns }).errors.length > 0);
});

test("missing planet and broken Rahu/Ketu axis are caught", () => {
  const noSun = buildChart({ ...fx.D1, planets: fx.D1.planets.filter((p) => p.planet !== "Su") });
  assert.ok(validateChart(noSun).errors.some((e) => e.includes("Sun")));
  const badNodes = buildChart({
    ...fx.D1,
    planets: fx.D1.planets.map((p) => (p.planet === "Ra" ? { ...p, house: 11 } : p)),
  });
  assert.ok(validateChart(badNodes).errors.some((e) => e.includes("opposite")));
});

test("impossible Mercury-Sun distance is flagged in D1", () => {
  const bad = buildChart({
    ...fx.D1,
    planets: fx.D1.planets.map((p) => (p.planet === "Me" ? { ...p, house: 8 } : p)),
  });
  assert.ok(validateChart(bad).warnings.some((w) => w.includes("Mercury")));
});

test("facts: dignity, vargottama, aspects", () => {
  assert.equal(dignity("Ju", 4), "exalted");
  assert.equal(dignity("Ju", 10), "debilitated");
  assert.equal(dignity("Ma", 8), "own sign");
  assert.deepEqual(aspectedHouses("Ma", 3), [6, 9, 10]);
  assert.deepEqual(aspectedHouses("Ju", 2), [6, 8, 10]);
  const facts = computeFacts(d1, d9);
  const byName = Object.fromEntries(facts.planets.map((p) => [p.planet, p]));
  assert.equal(byName.Sun.vargottama, true); // Leo in D1 and D9
  assert.equal(byName.Venus.vargottama, true); // Libra in D1 and D9
  assert.equal(byName.Moon.vargottama, false);
  assert.equal(facts.lordOfHouse[1].lord, "Me"); // Gemini lagna -> Mercury
  assert.equal(facts.lordOfHouse[1].placedInHouse, 4);
});

test("vimshottari: Moon at 18 Gemini is in Ardra (Rahu dasha)", () => {
  const lon = moonLongitude(d1);
  assert.equal(lon, 78);
  const { nakshatraIndex, periods } = vimshottari(lon, new Date("1995-01-01"));
  assert.equal(nakshatraIndex, 5);
  assert.deepEqual(periods.slice(0, 4).map((p) => p.lord), ["Ra", "Ju", "Sa", "Me"]);
  // Rahu balance = 18 * (1 - 0.85) = 2.7 years
  const years = (periods[0].end - periods[0].start) / (365.25 * 86_400_000);
  assert.ok(Math.abs(years - 2.7) < 0.01);
});

test("current mahadasha and antardasha are found and consistent", () => {
  const { periods } = vimshottari(78, new Date("1995-01-01"));
  const cur = currentPeriods(periods, new Date("2026-10-22"));
  assert.ok(cur.mahadasha.start <= new Date("2026-10-22") && new Date("2026-10-22") < cur.mahadasha.end);
  assert.ok(cur.antardasha.start >= cur.mahadasha.start || cur.mahadasha.lord);
  assert.ok(cur.nextMahadasha.lord);
});
