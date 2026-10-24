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

/**
 * @param {{date: Date, lat: number, lon: number, nodeType?: "mean"|"true"}} p  date is the UTC instant
 */
export function computeCharts({ date, lat, lon, nodeType = "mean" }) {
  const { ayanamsa, ascendant, planets } = siderealPositions({ date, lat, lon, nodeType });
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
    d1, d9, details, positions,
    moonLongitude: planets.Mo.lon,
    ayanamsa: Number(ayanamsa.toFixed(4)),
    nodeType,
  };
}
