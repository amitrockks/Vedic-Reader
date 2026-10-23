// Core chart logic. Pure JavaScript, no AI, no network.
// This is where the rules from your "planet-sign-table-creator" skill live as code.

export const SIGNS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];

export const PLANETS = {
  Su: "Sun", Mo: "Moon", Ma: "Mars", Me: "Mercury", Ju: "Jupiter",
  Ve: "Venus", Sa: "Saturn", Ra: "Rahu", Ke: "Ketu",
  Ur: "Uranus", Ne: "Neptune", Pl: "Pluto",
};

// The nine grahas every Vedic chart must contain. Ur/Ne/Pl are optional extras.
export const CORE_PLANETS = ["Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa", "Ra", "Ke"];

const wrap12 = (n) => ((n % 12) + 12) % 12;

/** Sign number (1-12) sitting in a house (1-12), whole-sign system. */
export function signOfHouse(lagnaSign, house) {
  return wrap12(lagnaSign - 1 + house - 1) + 1;
}

/** House number (1-12) that a sign occupies for a given lagna sign. */
export function houseOfSign(lagnaSign, sign) {
  return wrap12(sign - lagnaSign) + 1;
}

/**
 * Each printed sign number in a house "votes" for the lagna it implies.
 * Returns the winning lagna sign and how many numbers agreed.
 */
export function inferLagna(houses) {
  const votes = new Map();
  for (const h of houses) {
    if (!h.printedSign) continue;
    const implied = wrap12(h.printedSign - 1 - (h.house - 1)) + 1;
    votes.set(implied, (votes.get(implied) ?? 0) + 1);
  }
  let best = null;
  for (const [lagna, count] of votes) {
    if (!best || count > best.count) best = { lagna, count };
  }
  return best ? { lagnaSign: best.lagna, votes: best.count, total: [...votes.values()].reduce((a, b) => a + b, 0) } : null;
}

/**
 * Build a full normalized chart.
 * @param {{name:string, lagnaSign:number, planets:Array<{planet:string, house:number, degree?:number|null, retrograde?:boolean}>}} input
 */
export function buildChart({ name, lagnaSign, planets }) {
  const houses = Array.from({ length: 12 }, (_, i) => {
    const house = i + 1;
    const sign = signOfHouse(lagnaSign, house);
    return { house, sign, signName: SIGNS[sign - 1], planets: [] };
  });
  const byPlanet = {};
  for (const p of planets) {
    const h = houses[p.house - 1];
    const entry = {
      planet: p.planet,
      name: PLANETS[p.planet],
      house: h.house,
      sign: h.sign,
      signName: h.signName,
      degree: p.degree ?? null,
      retrograde: Boolean(p.retrograde),
    };
    h.planets.push(entry);
    byPlanet[p.planet] = entry;
  }
  return { name, lagnaSign, lagnaSignName: SIGNS[lagnaSign - 1], houses, byPlanet };
}

/**
 * Sanity checks that catch misreads before they reach the reading.
 * @param {ReturnType<typeof buildChart>} chart
 * @param {{printedSigns?: Array<{house:number, printedSign:number|null}>}} [opts]
 * @returns {{errors:string[], warnings:string[]}}
 */
export function validateChart(chart, opts = {}) {
  const errors = [];
  const warnings = [];
  const seen = new Set();

  if (!Number.isInteger(chart.lagnaSign) || chart.lagnaSign < 1 || chart.lagnaSign > 12) {
    errors.push(`Lagna sign must be 1-12, got ${chart.lagnaSign}.`);
    return { errors, warnings };
  }

  // 1. Printed sign numbers must match the whole-sign rule.
  if (opts.printedSigns) {
    const mismatched = opts.printedSigns.filter(
      (p) => p.printedSign && p.printedSign !== signOfHouse(chart.lagnaSign, p.house),
    );
    const inferred = inferLagna(opts.printedSigns);
    if (inferred && inferred.lagnaSign !== chart.lagnaSign) {
      errors.push(
        `Lagna read as ${chart.lagnaSign} but the printed sign numbers imply ${inferred.lagnaSign} (${inferred.votes}/${inferred.total} agree).`,
      );
    } else if (mismatched.length) {
      warnings.push(
        `Printed sign number disagrees with the whole-sign rule in house(s): ${mismatched.map((m) => m.house).join(", ")}.`,
      );
    }
  }

  // 2. No planet twice, all nine grahas present.
  for (const h of chart.houses) {
    for (const p of h.planets) {
      if (seen.has(p.planet)) errors.push(`${p.name} appears more than once.`);
      seen.add(p.planet);
    }
  }
  for (const code of CORE_PLANETS) {
    if (!seen.has(code)) errors.push(`${PLANETS[code]} was not found in the chart.`);
  }

  // 3. Rahu and Ketu are always exactly 6 houses apart.
  const { Ra, Ke } = chart.byPlanet;
  if (Ra && Ke && wrap12(Ra.house - Ke.house) !== 6) {
    errors.push(`Rahu (house ${Ra.house}) and Ketu (house ${Ke.house}) must be opposite each other.`);
  }

  // 4. D1-only: Mercury stays within ~28 degrees of the Sun, Venus within ~48.
  if (chart.name === "D1") {
    const { Su, Me, Ve } = chart.byPlanet;
    if (Su && Me && Math.min(wrap12(Me.house - Su.house), wrap12(Su.house - Me.house)) > 1) {
      warnings.push("Mercury is more than one house from the Sun, which is impossible in a D1 chart. Check Sun and Mercury.");
    }
    if (Su && Ve && Math.min(wrap12(Ve.house - Su.house), wrap12(Su.house - Ve.house)) > 2) {
      warnings.push("Venus is more than two houses from the Sun, which is impossible in a D1 chart. Check Sun and Venus.");
    }
  }

  return { errors, warnings };
}
