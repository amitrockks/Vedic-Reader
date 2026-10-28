// Birth data -> D1 and D9 in the same shape the rest of the app already uses.
import { siderealPositions } from "./ephemeris.js";
import { houseOfSign, PLANETS, SIGNS } from "../chart.js";
import { nakshatraOf } from "../facts.js";

export const signOf = (lon) => Math.floor(lon / 30) + 1;
export const degreeInSign = (lon) => lon % 30;

/**
 * Navamsa (D9) sign of a sidereal longitude. Each sign holds nine 3 deg 20 min parts and the
 * parts run on through the zodiac: Aries part 1 is Aries, Taurus part 1 is Capricorn, and so on.
 */
export const navamsaSign = (lon) => (Math.floor(lon / (30 / 9)) % 12) + 1;

const dms = (deg) => {
  let d = Math.floor(deg);
  let m = Math.round((deg - d) * 60);
  if (m === 60) { d += 1; m = 0; }
  return { degree: d, minute: m };
};

/** Human-readable description of a sidereal longitude: sign, degree, minute, nakshatra, pada. */
export function describeLongitude(name, lonDeg, retrograde = false) {
  const nak = nakshatraOf(lonDeg);
  return {
    name,
    longitude: Number(lonDeg.toFixed(4)),
    sign: SIGNS[signOf(lonDeg) - 1],
    ...dms(degreeInSign(lonDeg)),
    retrograde,
    nakshatra: nak.name,
    pada: nak.pada,
    nakshatraLord: nak.lordName,
  };
}

const wrapDiff = (a, b) => ((b - a + 540) % 360) - 180;
const timeText = (min) => (min < 1 ? `about ${Math.max(1, Math.round(min * 60))} seconds` : min < 1.5 ? "about a minute" : `about ${Math.round(min)} minutes`);

/**
 * Warn when a body sits so close to a sign or D9 boundary that a small error in the birth time (or in
 * the coordinates, or another site's ayanamsa) would move it to a different sign.
 * `perMinute` is how far the body moves in one minute of time, in degrees.
 */
export function closeCall(name, lon, perMinute, withinMinutes) {
  if (!(perMinute > 0)) return null;
  let best = null;
  for (const [kind, size] of [["sign", 30], ["navamsa", 30 / 9]]) {
    const pos = lon % size;
    for (const [dist, later] of [[size - pos, true], [pos, false]]) {
      const minutes = dist / perMinute;
      if (!best || minutes < best.minutes) best = { kind, later, minutes };
    }
  }
  if (best.minutes > withinMinutes) return null;
  const now = best.kind === "sign" ? signOf(lon) : navamsaSign(lon);
  const other = ((now - 1 + (best.later ? 1 : 11)) % 12) + 1;
  const { degree, minute } = dms(degreeInSign(lon));
  const what = best.kind === "sign" ? "sign" : "D9 (navamsa) sign";
  return {
    body: name,
    kind: best.kind,
    minutes: Number(best.minutes.toFixed(2)),
    message: `${name} is at ${degree}°${String(minute).padStart(2, "0")}′ ${SIGNS[signOf(lon) - 1]}, ${timeText(best.minutes)} ${best.later ? "before" : "after"} a ${what} change. Born ${best.later ? "later" : "earlier"} by that much, its ${what} would be ${SIGNS[other - 1]} instead of ${SIGNS[now - 1] }. Other sites can differ here by a tiny rounding or coordinate difference, so check the birth time.`,
  };
}

/**
 * @param {{date: Date, lat: number, lon: number, nodeType?: "mean"|"true"}} p  date is the UTC instant
 */
export function computeCharts({ date, lat, lon, nodeType = "mean" }) {
  const { ayanamsa, ascendant, planets } = siderealPositions({ date, lat, lon, nodeType });
  // Speed over the next minute, to turn "degrees from a boundary" into "minutes of birth time"
  const later = siderealPositions({ date: new Date(date.getTime() + 60000), lat, lon, nodeType });
  const closeCalls = [
    closeCall("The ascendant", ascendant, wrapDiff(ascendant, later.ascendant), 5),
    closeCall("The Moon", planets.Mo.lon, wrapDiff(planets.Mo.lon, later.planets.Mo.lon), 20),
  ].filter(Boolean);
  const lagna1 = signOf(ascendant);
  const lagna9 = navamsaSign(ascendant);

  const d1 = {
    lagnaSign: lagna1,
    planets: Object.entries(planets).map(([code, p]) => ({
      planet: code,
      house: houseOfSign(lagna1, signOf(p.lon)),
      degree: Math.floor(degreeInSign(p.lon)),
      retrograde: p.retrograde,
    })),
  };
  const d9 = {
    lagnaSign: lagna9,
    planets: Object.entries(planets).map(([code, p]) => ({
      planet: code,
      house: houseOfSign(lagna9, navamsaSign(p.lon)),
      degree: null,
      retrograde: false,
    })),
  };

  const details = [
    describeLongitude("Ascendant", ascendant),
    ...Object.entries(planets).map(([code, p]) => describeLongitude(PLANETS[code], p.lon, p.retrograde)),
  ];

  // Exact longitudes keyed by planet code (plus "Asc"), used for dasha and nakshatras
  const positions = Object.fromEntries([["Asc", ascendant], ...Object.entries(planets).map(([c, p]) => [c, p.lon])]);

  return {
    d1, d9, details, positions, closeCalls,
    moonLongitude: planets.Mo.lon,
    ayanamsa: Number(ayanamsa.toFixed(4)),
    nodeType,
  };
}
