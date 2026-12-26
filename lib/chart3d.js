// Turns a chart the app already has into the plain data the 3D viewer draws. Pure JavaScript, no network.
// Birth-data charts carry exact longitudes (computed.details). Charts read from an image only know each
// planet's sign, house and sometimes its degree, so those are placed inside the sign and marked approximate.
import { nakshatraOf } from "./facts.js";
import { SIGNS } from "./chart.js";

export const CODES = ["Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa", "Ra", "Ke"]; // the nine grahas; Uranus, Neptune and Pluto are not part of Jyotish
const NAMES = { Su: "Sun", Mo: "Moon", Ma: "Mars", Me: "Mercury", Ju: "Jupiter", Ve: "Venus", Sa: "Saturn", Ra: "Rahu", Ke: "Ketu" };

const dms = (inSign) => {
  let deg = Math.floor(inSign);
  let min = Math.round((inSign - deg) * 60);
  if (min === 60) { deg += 1; min = 0; }
  return { deg, min };
};

function build({ label, lagnaLon, planets, approx }) {
  const nak = (lon) => nakshatraOf(((lon % 360) + 360) % 360);
  const lagnaNak = nak(lagnaLon);
  return {
    label,
    approx,
    lagna: { lon: lagnaLon, ...dms(lagnaLon % 30), nak: lagnaNak.name, pada: lagnaNak.pada },
    planets: planets.map((p) => {
      const n = nak(p.lon);
      return { code: p.code, name: NAMES[p.code], lon: p.lon, retro: !!p.retro, ...dms(p.lon % 30), nak: n.name, pada: n.pada, lord: n.lordName };
    }),
  };
}

/** From the result of /api/compute (saved with a reading as `computed`). Returns null when it is not usable. */
export function fromComputed(computed, label) {
  const pos = computed?.positions;
  const details = computed?.details;
  if (!pos || typeof pos.Asc !== "number" || !Array.isArray(details)) return null;
  const retro = Object.fromEntries(details.map((d) => [d.name, !!d.retrogradeMotion || !!d.retrograde]));
  const planets = CODES.filter((c) => typeof pos[c] === "number").map((c) => ({ code: c, lon: pos[c], retro: retro[NAMES[c]] }));
  if (planets.length !== 9) return null;
  return build({ label, lagnaLon: pos.Asc, planets, approx: false });
}

/** From a D1 chart read from an image: { lagnaSign (1-12), planets: [{ planet, house, degree?, retrograde? }] }. */
export function fromD1(d1, label) {
  if (!d1 || !(d1.lagnaSign >= 1 && d1.lagnaSign <= 12) || !Array.isArray(d1.planets)) return null;
  const planets = [];
  for (const code of CODES) {
    const p = d1.planets.find((x) => x.planet === code);
    if (!p || !(p.house >= 1 && p.house <= 12)) return null;
    const sign = ((d1.lagnaSign - 1 + p.house - 1) % 12);          // 0-based sign of that house
    const deg = Number.isFinite(p.degree) ? Math.min(29, Math.max(0, p.degree)) + 0.5 : 15; // mid-sign when the degree is unknown
    planets.push({ code, lon: sign * 30 + deg, retro: !!p.retrograde });
  }
  return build({ label, lagnaLon: (d1.lagnaSign - 1) * 30 + 15, planets, approx: true });
}

/** Best chart we can make from a saved reading's data or the live page state. */
export function chart3dFrom({ computed, charts, label }) {
  return fromComputed(computed, label) ?? fromD1(charts?.D1, label);
}

export const signName = (lon) => SIGNS[Math.floor((((lon % 360) + 360) % 360) / 30)];

// ---- What the viewer shows about each planet (whole-sign houses from the ascendant, Parashari aspects) ----
export const SIGN_INFO = [
  ["Aries", "\u2648", "fire"], ["Taurus", "\u2649", "earth"], ["Gemini", "\u264A", "air"], ["Cancer", "\u264B", "water"],
  ["Leo", "\u264C", "fire"], ["Virgo", "\u264D", "earth"], ["Libra", "\u264E", "air"], ["Scorpio", "\u264F", "water"],
  ["Sagittarius", "\u2650", "fire"], ["Capricorn", "\u2651", "earth"], ["Aquarius", "\u2652", "air"], ["Pisces", "\u2653", "water"],
];
export const ELEMENT_COLORS = { fire: 0xee8a6a, earth: 0x8cc79a, air: 0x9db6ee, water: 0x5fc4be };

// glyph, colour, size and orbit radius for the scene (Chaldean order outward from the Moon), plus the dignity table.
// `asp` lists the extra aspects (in houses counted from the planet) on top of the seventh that every planet casts.
export const PLANET_INFO = {
  Su: { glyph: "\u2609", color: 0xf0b95a, r: 0.34, orbit: 3.3, own: ["Leo"], ex: "Aries", deb: "Libra" },
  Mo: { glyph: "\u263D", color: 0xe8eefc, r: 0.26, orbit: 1.5, own: ["Cancer"], ex: "Taurus", deb: "Scorpio" },
  Ma: { glyph: "\u2642", color: 0xe2674a, r: 0.27, orbit: 3.8, own: ["Aries", "Scorpio"], ex: "Capricorn", deb: "Cancer", asp: [4, 8] },
  Me: { glyph: "\u263F", color: 0x7fcf9a, r: 0.21, orbit: 2.1, own: ["Gemini", "Virgo"], ex: "Virgo", deb: "Pisces" },
  Ju: { glyph: "\u2643", color: 0xf3cf74, r: 0.36, orbit: 4.3, own: ["Sagittarius", "Pisces"], ex: "Cancer", deb: "Capricorn", asp: [5, 9] },
  Ve: { glyph: "\u2640", color: 0xf2a6c4, r: 0.27, orbit: 2.7, own: ["Taurus", "Libra"], ex: "Pisces", deb: "Virgo" },
  Sa: { glyph: "\u2644", color: 0x8aa0c8, r: 0.31, orbit: 4.8, own: ["Capricorn", "Aquarius"], ex: "Libra", deb: "Aries", asp: [3, 10] },
  Ra: { glyph: "\u260A", color: 0x8e78d0, r: 0.21, orbit: 5.15 },
  Ke: { glyph: "\u260B", color: 0xb98260, r: 0.21, orbit: 5.15 },
};

export const lagnaSignIndex = (chart) => Math.floor(chart.lagna.lon / 30); // 0-based
export const signIndexOf = (lon) => Math.floor((((lon % 360) + 360) % 360) / 30);
export const houseOf = (chart, lon) => ((signIndexOf(lon) - lagnaSignIndex(chart) + 12) % 12) + 1;
export const signOfHouse = (chart, house) => SIGN_INFO[(lagnaSignIndex(chart) + house - 1) % 12][0];

/** Sign, house, dignity, aspected houses and sign-mates for one planet. */
export function describePlanet(chart, code) {
  const p = chart.planets.find((x) => x.code === code);
  const info = PLANET_INFO[code];
  if (!p) return null;
  const signIdx = signIndexOf(p.lon);
  const sign = SIGN_INFO[signIdx][0];
  const house = houseOf(chart, p.lon);
  let dignity = "";
  if (info.ex) dignity = sign === info.ex ? "Exalted" : sign === info.deb ? "Debilitated" : info.own.includes(sign) ? "Own sign" : "";
  const counts = code === "Ra" || code === "Ke" ? [7] : [7, ...(info.asp ?? [])]; // Rahu and Ketu: seventh only (traditions differ)
  const aspects = counts.map((n) => ((house + n - 2) % 12) + 1).sort((a, b) => a - b).map((h) => ({ house: h, sign: signOfHouse(chart, h) }));
  const mates = chart.planets.filter((q) => q.code !== code && signIndexOf(q.lon) === signIdx).map((q) => q.name);
  return { planet: p, sign, house, dignity, aspects, mates };
}
