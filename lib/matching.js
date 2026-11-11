// Kundali matching: the traditional eight-part Ashtakoota ("Guna Milan") score out of 36, plus the Nadi, Bhakoot and Mangal checks.
// Pure arithmetic on two people's Moon positions (and Mars for Mangal). No AI and no network.
//
// The point tables are a convention: almanacs and calculators differ in a few cells (Vashya and Gana especially).
// This file follows the common North Indian (Parashari) scheme. Every table is in this one file so it is easy to audit.
// Roles: scores are directional in the tradition, so one person is treated as the "groom" and the other as the "bride".
import { SIGN_LORDS, nakshatraOf } from "./facts.js";
import { SIGNS } from "./chart.js";

const signOf = (lon) => Math.floor(lon / 30) + 1; // 1..12
const degInSign = (lon) => lon % 30;

// ---- Varna (1): by Moon sign. Groom's class must be equal or higher than the bride's.
const VARNA_NAMES = ["Brahmin", "Kshatriya", "Vaishya", "Shudra"]; // highest first
// Aries..Pisces: fire = Kshatriya, earth = Vaishya, air = Shudra, water = Brahmin
const VARNA_INDEX = [1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0];

// ---- Vashya (2): five groups; half-sign split for Sagittarius and Capricorn.
const VASHYA_NAMES = ["Chatushpada", "Manava", "Jalachara", "Vanachara", "Keeta"];
export function vashyaGroup(sign, degree) {
  if (sign === 1 || sign === 2) return 0;
  if (sign === 9) return degree < 15 ? 1 : 0;
  if (sign === 10) return degree < 15 ? 0 : 2;
  if (sign === 3 || sign === 6 || sign === 7 || sign === 11) return 1;
  if (sign === 4 || sign === 12) return 2;
  if (sign === 5) return 3;
  return 4; // Scorpio
}
// Rows: bride's group, columns: groom's group
const VASHYA = [
  [2, 1, 1, 0.5, 1],
  [1, 2, 0.5, 0, 1],
  [1, 0.5, 2, 1, 1],
  [0, 0, 0, 2, 0],
  [1, 1, 1, 0, 2],
];

// ---- Yoni (4): animal of each nakshatra; symmetric 14x14 table.
const YONI_NAMES = ["Horse", "Elephant", "Sheep", "Serpent", "Dog", "Cat", "Rat", "Cow", "Buffalo", "Tiger", "Deer", "Monkey", "Mongoose", "Lion"];
const YONI_OF_NAKSHATRA = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1];
export const YONI = [
  [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 1, 3, 2, 1],
  [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0],
  [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
  [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2],
  [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1],
  [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
  [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2],
  [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1],
  [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1],
  [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1],
  [1, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1],
  [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
  [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2],
  [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4],
];

// ---- Graha Maitri (5): natural friendship of the two Moon-sign lords.
const FRIENDS = { Su: ["Mo", "Ma", "Ju"], Mo: ["Su", "Me"], Ma: ["Su", "Mo", "Ju"], Me: ["Su", "Ve"], Ju: ["Su", "Mo", "Ma"], Ve: ["Me", "Sa"], Sa: ["Me", "Ve"] };
const ENEMIES = { Su: ["Ve", "Sa"], Mo: [], Ma: ["Me"], Me: ["Mo"], Ju: ["Me", "Ve"], Ve: ["Su", "Mo"], Sa: ["Su", "Mo", "Ma"] };
const attitude = (from, to) => (FRIENDS[from].includes(to) ? "friend" : ENEMIES[from].includes(to) ? "enemy" : "neutral");
export function maitriScore(lordA, lordB) {
  if (lordA === lordB) return 5;
  const pair = [attitude(lordA, lordB), attitude(lordB, lordA)].sort().join("+");
  return { "friend+friend": 5, "friend+neutral": 4, "neutral+neutral": 3, "enemy+friend": 1, "enemy+neutral": 0.5, "enemy+enemy": 0 }[pair];
}
export const areFriends = (a, b) => a === b || (attitude(a, b) === "friend" && attitude(b, a) === "friend");

// ---- Gana (6): Deva / Manushya / Rakshasa by nakshatra. Rows: bride, columns: groom.
const GANA_NAMES = ["Deva", "Manushya", "Rakshasa"];
const GANA_OF_NAKSHATRA = [0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0];
const GANA = [
  [6, 6, 0],
  [5, 6, 0],
  [1, 0, 6],
];

// ---- Nadi (8): three channels repeating through the nakshatras; the same Nadi scores 0.
const NADI_NAMES = ["Aadi", "Madhya", "Antya"];
const nadiOf = (i) => [0, 1, 2, 2, 1, 0][i % 6];

const PLANET_NAMES = { Su: "Sun", Mo: "Moon", Ma: "Mars", Me: "Mercury", Ju: "Jupiter", Ve: "Venus", Sa: "Saturn" };

const TARA_BAD = new Set([3, 5, 7]);
const BHAKOOT_DOSHA = [[2, 12], [5, 9], [6, 8]];

/** Moon facts for one person from the exact Moon longitude. */
export function moonFacts(moonLon) {
  const sign = signOf(moonLon);
  const nak = nakshatraOf(moonLon);
  return { sign, signName: SIGNS[sign - 1], degree: degInSign(moonLon), nakshatraIndex: nak.index, nakshatra: nak.name, pada: nak.pada, lord: SIGN_LORDS[sign - 1] };
}

/** Eight kootas. `groom` and `bride` are moonFacts(). */
export function ashtakoota(groom, bride) {
  const kootas = [];
  const add = (key, name, max, score, groomText, brideText, note) => kootas.push({ key, name, max, score, groom: groomText, bride: brideText, note });

  const gv = VARNA_INDEX[groom.sign - 1];
  const bv = VARNA_INDEX[bride.sign - 1];
  add("varna", "Varna", 1, gv <= bv ? 1 : 0, VARNA_NAMES[gv], VARNA_NAMES[bv], "Temperament and ego. Full point when the groom's class is equal or higher.");

  const gvh = vashyaGroup(groom.sign, groom.degree);
  const bvh = vashyaGroup(bride.sign, bride.degree);
  add("vashya", "Vashya", 2, VASHYA[bvh][gvh], VASHYA_NAMES[gvh], VASHYA_NAMES[bvh], "Mutual influence and ease of understanding each other.");

  const count = (from, to) => ((to - from + 27) % 27) + 1;
  const tara = (n) => (n % 9 === 0 ? 9 : n % 9);
  const t1 = tara(count(bride.nakshatraIndex, groom.nakshatraIndex));
  const t2 = tara(count(groom.nakshatraIndex, bride.nakshatraIndex));
  add("tara", "Tara", 3, (TARA_BAD.has(t1) ? 0 : 1.5) + (TARA_BAD.has(t2) ? 0 : 1.5), groom.nakshatra, bride.nakshatra, "Health and fortune, from the distance between the two birth stars counted both ways.");

  const gy = YONI_OF_NAKSHATRA[groom.nakshatraIndex];
  const by = YONI_OF_NAKSHATRA[bride.nakshatraIndex];
  add("yoni", "Yoni", 4, YONI[by][gy], YONI_NAMES[gy], YONI_NAMES[by], "Natural compatibility and closeness.");

  add("maitri", "Graha Maitri", 5, maitriScore(groom.lord, bride.lord), PLANET_NAMES[groom.lord], PLANET_NAMES[bride.lord], "Friendship between the rulers of the two Moon signs: mental compatibility.");

  const gg = GANA_OF_NAKSHATRA[groom.nakshatraIndex];
  const bg = GANA_OF_NAKSHATRA[bride.nakshatraIndex];
  add("gana", "Gana", 6, GANA[bg][gg], GANA_NAMES[gg], GANA_NAMES[bg], "Temperament: divine, human or intense.");

  const dist = ((groom.sign - bride.sign + 12) % 12) + 1;
  const bhakootBad = BHAKOOT_DOSHA.some(([a, b]) => dist === a || dist === b);
  add("bhakoot", "Bhakoot", 7, bhakootBad ? 0 : 7, groom.signName, bride.signName, "Family welfare, finances and emotional bond, from how the two Moon signs sit from each other.");

  const gn = nadiOf(groom.nakshatraIndex);
  const bn = nadiOf(bride.nakshatraIndex);
  add("nadi", "Nadi", 8, gn === bn ? 0 : 8, NADI_NAMES[gn], NADI_NAMES[bn], "Health and the constitution of children. The same Nadi scores 0.");

  const total = kootas.reduce((s, k) => s + k.score, 0);
  return { kootas, total, max: 36, bhakootDistance: dist };
}

const MANGAL_HOUSES = [1, 2, 4, 7, 8, 12];
const MARS_STRONG_SIGNS = [1, 8, 10]; // own signs and exaltation

/** Mangal (Kuja) dosha for one person: Mars from the Lagna and from the Moon. */
export function mangalDosha(positions) {
  const marsSign = signOf(positions.Ma);
  const houseFrom = (base) => ((marsSign - signOf(base) + 12) % 12) + 1;
  const fromLagna = houseFrom(positions.Asc);
  const fromMoon = houseFrom(positions.Mo);
  const byLagna = MANGAL_HOUSES.includes(fromLagna);
  const byMoon = MANGAL_HOUSES.includes(fromMoon);
  return { present: byLagna || byMoon, fromLagna, fromMoon, byLagna, byMoon, marsSign: SIGNS[marsSign - 1], marsStrong: MARS_STRONG_SIGNS.includes(marsSign) };
}

/** Traditional exceptions that soften the Nadi and Bhakoot doshas. Reported only; the raw score is kept. */
function doshaNotes(groom, bride, kootas, mangal) {
  const byKey = Object.fromEntries(kootas.map((k) => [k.key, k]));
  const notes = [];
  const nadi = byKey.nadi.score === 0;
  if (nadi) {
    const soft = [];
    if (groom.sign === bride.sign && groom.nakshatraIndex !== bride.nakshatraIndex) soft.push("the two Moon signs are the same but the birth stars differ");
    if (groom.nakshatraIndex === bride.nakshatraIndex && groom.pada !== bride.pada) soft.push("the birth star is the same but the pada differs");
    notes.push({ key: "nadi", present: true, text: "Both share the same Nadi (Nadi dosha), which scores 0 of 8." + (soft.length ? ` Tradition treats it as softened when ${soft.join(" or ")}.` : " It is the heaviest single loss in the score.") });
  }
  const bhakoot = byKey.bhakoot.score === 0;
  if (bhakoot) {
    const cancel = areFriends(groom.lord, bride.lord);
    notes.push({ key: "bhakoot", present: true, text: "The Moon signs fall in a 2/12, 5/9 or 6/8 relationship (Bhakoot dosha), which scores 0 of 7." + (cancel ? " Tradition cancels it here because the two Moon-sign lords are the same planet or mutual friends." : "") });
  }
  const g = mangal.groom;
  const b = mangal.bride;
  if (g.present && b.present) notes.push({ key: "mangal", present: true, text: "Both charts have Mangal dosha (Mars in a sensitive house). Tradition treats this as balancing out." });
  else if (g.present || b.present) notes.push({ key: "mangal", present: true, text: `Only the ${g.present ? "groom's" : "bride's"} chart has Mangal dosha (Mars in a sensitive house).${(g.present ? g : b).marsStrong ? " Mars is in a strong sign there, which tradition says softens it." : " Tradition suggests checking remedies and the strength of Mars in that chart."}` });
  else notes.push({ key: "mangal", present: false, text: "Neither chart has Mangal dosha." });
  return notes;
}

export function verdict(total) {
  if (total >= 33) return { band: "Excellent", text: "A very high score. Traditionally an excellent match." };
  if (total >= 25) return { band: "Very good", text: "A high score. Traditionally a very good match." };
  if (total >= 18) return { band: "Acceptable", text: "At or above the traditional minimum of 18. Traditionally acceptable, so look at the individual parts." };
  return { band: "Below the traditional minimum", text: "Below the traditional minimum of 18. That is one traditional input, not a verdict on a relationship: look at which parts lost points." };
}

/**
 * Whole match. `groomPositions` and `bridePositions` are exact longitudes keyed by planet code plus "Asc",
 * as returned by computeCharts().positions.
 */
export function matchCharts(groomPositions, bridePositions) {
  const groom = moonFacts(groomPositions.Mo);
  const bride = moonFacts(bridePositions.Mo);
  const result = ashtakoota(groom, bride);
  const mangal = { groom: mangalDosha(groomPositions), bride: mangalDosha(bridePositions) };
  return { ...result, groom, bride, mangal, notes: doshaNotes(groom, bride, result.kootas, mangal), verdict: verdict(result.total) };
}

