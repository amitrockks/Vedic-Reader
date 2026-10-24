// Facts computed in code and handed to the LLM, so it never has to do this math itself.
import { SIGNS, PLANETS, houseOfSign } from "./chart.js";

// Sign lords, Aries..Pisces
export const SIGN_LORDS = ["Ma", "Ve", "Me", "Mo", "Su", "Me", "Ve", "Ma", "Ju", "Sa", "Sa", "Ju"];

const EXALTED = { Su: 1, Mo: 2, Ma: 10, Me: 6, Ju: 4, Ve: 12, Sa: 7 };
const OWN = { Su: [5], Mo: [4], Ma: [1, 8], Me: [3, 6], Ju: [9, 12], Ve: [2, 7], Sa: [10, 11] };

// Moolatrikona: the stronger part of a planet's own sign, as [sign, fromDegree, toDegree]
const MOOLATRIKONA = { Su: [5, 0, 20], Mo: [2, 4, 20], Ma: [1, 0, 12], Ju: [9, 0, 10], Ve: [7, 0, 15], Sa: [11, 0, 20] };
// Mercury is exalted in all of Virgo, so Virgo is never labelled moolatrikona for it.

/**
 * Dignity for Sun..Saturn. Rahu/Ketu are left out because traditions disagree.
 * `degree` (0-29, optional) lets us tell moolatrikona from plain own sign.
 */
export function dignity(planet, sign, degree = null) {
  if (EXALTED[planet] === sign) return "exalted";
  if (EXALTED[planet] && ((EXALTED[planet] + 5) % 12) + 1 === sign) return "debilitated";
  const mt = MOOLATRIKONA[planet];
  if (mt && mt[0] === sign && degree != null && degree >= mt[1] && degree < mt[2]) return "moolatrikona";
  if (OWN[planet]?.includes(sign)) return "own sign";
  return null;
}

// Combustion orbs in degrees from the Sun (Mercury and Venus use a smaller orb when retrograde)
const COMBUST_ORB = { Mo: 12, Ma: 17, Me: 14, Ju: 11, Ve: 10, Sa: 15 };
const COMBUST_ORB_RETRO = { Me: 12, Ve: 8 };

/** True if the planet is within its combustion orb of the Sun. Needs degrees for both. */
export function isCombust(planet, planetEntry, sunEntry) {
  if (!COMBUST_ORB[planet] || !sunEntry || planetEntry.degree == null || sunEntry.degree == null) return null;
  const lon = (e) => (e.sign - 1) * 30 + e.degree;
  const raw = Math.abs(lon(planetEntry) - lon(sunEntry)) % 360;
  const diff = Math.min(raw, 360 - raw);
  const orb = (planetEntry.retrograde && COMBUST_ORB_RETRO[planet]) || COMBUST_ORB[planet];
  return diff <= orb;
}

// Special aspects, counted as "Nth house from the planet" (7th is universal)
const ASPECT_OFFSETS = { Ma: [4, 7, 8], Ju: [5, 7, 9], Sa: [3, 7, 10] };
const DEFAULT_ASPECTS = [7];

export function aspectedHouses(planet, fromHouse) {
  return (ASPECT_OFFSETS[planet] ?? DEFAULT_ASPECTS).map((n) => ((fromHouse - 1 + n - 1) % 12) + 1);
}

/** Everything the interpretation needs, in plain structured form. */
export function computeFacts(d1, d9) {
  const lordOfHouse = {};
  for (const h of d1.houses) {
    const lord = SIGN_LORDS[h.sign - 1];
    lordOfHouse[h.house] = { lord, lordName: PLANETS[lord], placedInHouse: d1.byPlanet[lord]?.house ?? null };
  }

  const planets = Object.values(d1.byPlanet).map((p) => {
    const inD9 = d9?.byPlanet[p.planet];
    return {
      planet: p.name,
      d1: { house: p.house, sign: p.signName, degree: p.degree, retrograde: p.retrograde, dignity: dignity(p.planet, p.sign, p.degree), combust: isCombust(p.planet, p, d1.byPlanet.Su) },
      d9: inD9 ? { house: inD9.house, sign: inD9.signName, dignity: dignity(p.planet, inD9.sign) } : null,
      vargottama: Boolean(inD9 && inD9.sign === p.sign),
      rulesHouses: d1.houses.filter((h) => SIGN_LORDS[h.sign - 1] === p.planet).map((h) => h.house),
      aspectsHouses: aspectedHouses(p.planet, p.house),
    };
  });

  const conjunctions = d1.houses
    .filter((h) => h.planets.length > 1)
    .map((h) => ({ house: h.house, sign: h.signName, planets: h.planets.map((p) => p.name) }));

  return { lagna: d1.lagnaSignName, lordOfHouse, planets, conjunctions };
}

// ---------- Vimshottari dasha ----------
const DASHA_ORDER = ["Ke", "Ve", "Su", "Mo", "Ma", "Ra", "Ju", "Sa", "Me"];
const DASHA_YEARS = { Ke: 7, Ve: 20, Su: 6, Mo: 10, Ma: 7, Ra: 18, Ju: 16, Sa: 19, Me: 17 };
const NAK_SPAN = 360 / 27;
const DAY = 86_400_000;
const YEAR = 365.25 * DAY;

export function moonLongitude(d1) {
  const mo = d1.byPlanet.Mo;
  if (!mo || mo.degree == null) return null;
  return (mo.sign - 1) * 30 + mo.degree;
}

/**
 * Approximate Vimshottari timeline from the Moon's longitude.
 * NOTE: charts show whole degrees only, so the balance of the first dasha can be
 * off by several months. Replace with ephemeris output when you add birth-data calculation.
 */
export function vimshottari(moonLon, birthDate) {
  const nak = Math.floor(moonLon / NAK_SPAN);
  const fractionElapsed = (moonLon % NAK_SPAN) / NAK_SPAN;
  const startIdx = nak % 9;
  const periods = [];
  let cursor = birthDate.getTime();
  for (let i = 0; i < 10; i++) {
    const lord = DASHA_ORDER[(startIdx + i) % 9];
    const years = DASHA_YEARS[lord] * (i === 0 ? 1 - fractionElapsed : 1);
    const end = cursor + years * YEAR;
    periods.push({ lord, name: PLANETS[lord], start: new Date(cursor), end: new Date(end) });
    cursor = end;
  }
  return { nakshatraIndex: nak, periods };
}

/** Current mahadasha, antardasha and the next mahadasha for a given date. */
export function currentPeriods(periods, now = new Date()) {
  const md = periods.find((p) => p.start <= now && now < p.end);
  if (!md) return null;
  const mdYears = DASHA_YEARS[md.lord];
  // Antardashas run through the full mahadasha length starting from its own lord.
  // For the partial first dasha, the earlier sub-periods already elapsed before birth.
  const fullStart = md.end.getTime() - mdYears * YEAR;
  let cursor = fullStart;
  const startIdx = DASHA_ORDER.indexOf(md.lord);
  let antar = null;
  for (let i = 0; i < 9; i++) {
    const lord = DASHA_ORDER[(startIdx + i) % 9];
    const end = cursor + (mdYears * DASHA_YEARS[lord] * YEAR) / 120;
    if (cursor <= now.getTime() && now.getTime() < end) {
      antar = { lord, name: PLANETS[lord], start: new Date(cursor), end: new Date(end) };
      break;
    }
    cursor = end;
  }
  const next = periods[periods.indexOf(md) + 1] ?? null;
  return { mahadasha: md, antardasha: antar, nextMahadasha: next };
}

// ---------- Nakshatras ----------
export const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha",
  "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
  "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada",
  "Uttara Bhadrapada", "Revati",
];

/** Nakshatra, pada (1-4) and ruling planet for a sidereal longitude in degrees. */
export function nakshatraOf(lon) {
  const index = Math.floor(lon / NAK_SPAN) % 27;
  const pada = Math.floor((lon % NAK_SPAN) / (NAK_SPAN / 4)) + 1;
  const lord = DASHA_ORDER[index % 9];
  return { index, name: NAKSHATRAS[index], pada, lord, lordName: PLANETS[lord] };
}
