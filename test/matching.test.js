import test from "node:test";
import assert from "node:assert/strict";
import { YONI, ashtakoota, maitriScore, areFriends, moonFacts, vashyaGroup, matchCharts, verdict } from "../lib/matching.js";

// Cross-check: the planet friendship rules reproduce the published 7x7 Graha Maitri table (rows: bride's lord, columns: groom's lord).
const ORDER = ["Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa"];
const PUBLISHED_MAITRI = [
  [5, 5, 5, 4, 5, 0, 0],
  [5, 5, 4, 1, 4, 0.5, 0.5],
  [5, 4, 5, 0.5, 5, 3, 0.5],
  [4, 1, 0.5, 5, 0.5, 5, 4],
  [5, 4, 5, 0.5, 5, 0.5, 3],
  [0, 0.5, 3, 5, 0.5, 5, 5],
  [0, 0.5, 0.5, 4, 3, 5, 5],
];

test("Graha Maitri rules reproduce the published table", () => {
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) assert.equal(maitriScore(ORDER[i], ORDER[j]), PUBLISHED_MAITRI[i][j], `${ORDER[i]} / ${ORDER[j]}`);
});

test("Yoni table is symmetric with 4 on the diagonal and the known enemy pairs at 0", () => {
  for (let i = 0; i < 14; i++) {
    assert.equal(YONI[i][i], 4);
    for (let j = 0; j < 14; j++) assert.equal(YONI[i][j], YONI[j][i]);
  }
  const idx = { Horse: 0, Elephant: 1, Sheep: 2, Serpent: 3, Dog: 4, Cat: 5, Rat: 6, Cow: 7, Buffalo: 8, Tiger: 9, Deer: 10, Monkey: 11, Mongoose: 12, Lion: 13 };
  for (const [a, b] of [["Cat", "Rat"], ["Serpent", "Mongoose"], ["Dog", "Deer"], ["Cow", "Tiger"], ["Horse", "Buffalo"], ["Elephant", "Lion"], ["Sheep", "Monkey"]]) assert.equal(YONI[idx[a]][idx[b]], 0, `${a}/${b}`);
});

const at = (signNo, degree = 5) => (signNo - 1) * 30 + degree; // sidereal longitude in a sign
const person = (moonLon) => moonFacts(moonLon);

test("identical Moons give the best of the same-nature parts and Nadi dosha", () => {
  const p = person(at(4, 5)); // Cancer, Pushya
  const r = ashtakoota(p, p);
  const by = Object.fromEntries(r.kootas.map((k) => [k.key, k.score]));
  assert.equal(by.varna, 1);
  assert.equal(by.vashya, 2);
  assert.equal(by.yoni, 4);
  assert.equal(by.maitri, 5);
  assert.equal(by.gana, 6);
  assert.equal(by.bhakoot, 7);
  assert.equal(by.nadi, 0); // same nakshatra means the same Nadi
  assert.equal(by.tara, 3); // distance 1 both ways: auspicious
  assert.equal(r.total, 28);
});

test("total is the sum of the parts and never above 36", () => {
  for (let g = 0; g < 360; g += 7.7) {
    for (let b = 0; b < 360; b += 11.3) {
      const r = ashtakoota(person(g), person(b));
      assert.equal(r.total, r.kootas.reduce((s, k) => s + k.score, 0));
      assert.ok(r.total >= 0 && r.total <= 36);
      for (const k of r.kootas) assert.ok(k.score >= 0 && k.score <= k.max, k.key);
    }
  }
});

test("Bhakoot: 2/12, 5/9 and 6/8 relationships score 0, all others 7", () => {
  const score = (gs, bs) => ashtakoota(person(at(gs)), person(at(bs))).kootas.find((k) => k.key === "bhakoot").score;
  assert.equal(score(2, 1), 0); // groom 2nd from bride
  assert.equal(score(1, 2), 0); // 12th
  assert.equal(score(5, 1), 0);
  assert.equal(score(9, 1), 0);
});

test("Bhakoot distance 7, 3/11, 4/10 and the same sign are favourable", () => {
  const score = (gs, bs) => ashtakoota(person(at(gs)), person(at(bs))).kootas.find((k) => k.key === "bhakoot").score;
  for (const [g, b] of [[1, 1], [7, 1], [3, 1], [11, 1], [4, 1], [10, 1]]) assert.equal(score(g, b), 7, `${g}/${b}`);
});

test("Varna: groom equal or higher than the bride scores 1", () => {
  const varna = (gs, bs) => ashtakoota(person(at(gs)), person(at(bs))).kootas.find((k) => k.key === "varna").score;
  assert.equal(varna(4, 3), 1); // Cancer (Brahmin) groom, Gemini (Shudra) bride
  assert.equal(varna(3, 4), 0);
  assert.equal(varna(1, 5), 1); // same class
});

test("Vashya groups follow the half-sign rules", () => {
  assert.equal(vashyaGroup(9, 5), 1); // first half of Sagittarius: human
  assert.equal(vashyaGroup(9, 20), 0); // second half: quadruped
  assert.equal(vashyaGroup(10, 5), 0);
  assert.equal(vashyaGroup(10, 20), 2);
  assert.equal(vashyaGroup(5, 1), 3);
  assert.equal(vashyaGroup(8, 1), 4);
});

test("Tara is directional-safe: a distance of 3, 5 or 7 loses 1.5 in that direction", () => {
  // Ashwini (0) bride and Ardra (5) groom: bride->groom count 6 (ok); groom->bride count 23 -> 23%9=5 (bad)
  const bride = person(at(1, 1)); // Ashwini
  const groom = person(at(3, 10)); // Ardra
  const t = ashtakoota(groom, bride).kootas.find((k) => k.key === "tara");
  assert.equal(t.score, 1.5);
});

test("friendship helpers", () => {
  assert.ok(areFriends("Su", "Mo"));
  assert.ok(!areFriends("Mo", "Me")); // Mercury treats the Moon as an enemy
  assert.equal(maitriScore("Ma", "Ma"), 5);
});

test("matchCharts gives a verdict, dosha notes and Mangal checks", () => {
  const pos = (moon, mars, asc) => ({ Mo: moon, Ma: mars, Asc: asc });
  const r = matchCharts(pos(at(4, 5), at(1, 10), at(1, 3)), pos(at(6, 20), at(7, 4), at(2, 10)));
  assert.ok(r.total >= 0 && r.total <= 36);
  assert.ok(r.verdict.band);
  assert.equal(r.mangal.groom.present, true); // Mars in the 1st house from the Lagna
  assert.ok(r.notes.some((n) => n.key === "mangal"));
});

test("verdict bands", () => {
  assert.equal(verdict(17.5).band, "Below the traditional minimum");
  assert.equal(verdict(18).band, "Acceptable");
  assert.equal(verdict(25).band, "Very good");
  assert.equal(verdict(33).band, "Excellent");
});
