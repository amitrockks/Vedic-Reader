// Pure-JS sidereal (Lahiri) positions. Planets come from astronomy-engine (MIT licence);
// the ayanamsa, lunar nodes and ascendant are computed here from standard formulas.
import * as Astronomy from "astronomy-engine";

const RAD = Math.PI / 180;
export const norm360 = (x) => ((x % 360) + 360) % 360;

const BODIES = {
  Su: Astronomy.Body.Sun, Mo: Astronomy.Body.Moon, Ma: Astronomy.Body.Mars, Me: Astronomy.Body.Mercury,
  Ju: Astronomy.Body.Jupiter, Ve: Astronomy.Body.Venus, Sa: Astronomy.Body.Saturn,
  Ur: Astronomy.Body.Uranus, Ne: Astronomy.Body.Neptune, Pl: Astronomy.Body.Pluto,
};

/** Julian centuries from J2000 for a JS Date (UT is close enough to TT for these formulas). */
const centuries = (date) => (date.getTime() / 86_400_000 + 2440587.5 - 2451545.0) / 36525;

// Lahiri (Chitrapaksha) ayanamsa: value at J2000 plus general precession in longitude.
const LAHIRI_J2000 = 23.857092353708822; // degrees, matches the Swiss Ephemeris
export function lahiriAyanamsa(date) {
  const T = centuries(date);
  return LAHIRI_J2000 + (5028.796195 * T + 1.1054348 * T * T) / 3600;
}

/** Apparent geocentric tropical longitude (true equinox of date), degrees. */
export function tropicalLongitude(code, date) {
  const vec = Astronomy.GeoVector(BODIES[code], date, true);
  return Astronomy.Ecliptic(vec).elon;
}

/** Mean lunar ascending node (Rahu), tropical, degrees. Meeus ch. 47. */
export function meanNode(date) {
  const T = centuries(date);
  return norm360(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + (T * T * T) / 467441 - (T ** 4) / 60616000);
}

/**
 * True (osculating) lunar node, tropical, degrees. Taken from the direction of the Moon's
 * orbital angular momentum, so it wobbles around the mean node by up to about 1.5 degrees.
 */
export function trueNode(date) {
  const h = 3_600_000; // one hour either side gives the Moon's velocity
  const at = (t) => Astronomy.Ecliptic(Astronomy.GeoMoon(new Date(t))).vec;
  const r = at(date.getTime());
  const before = at(date.getTime() - h);
  const after = at(date.getTime() + h);
  const v = { x: after.x - before.x, y: after.y - before.y, z: after.z - before.z };
  const hx = r.y * v.z - r.z * v.y;
  const hy = r.z * v.x - r.x * v.z;
  return norm360(Math.atan2(hx, -hy) / RAD);
}

/** Tropical ascendant for a place (lat north +, lon east +), degrees. */
export function tropicalAscendant(date, lat, lon) {
  const ramc = norm360(Astronomy.SiderealTime(date) * 15 + lon) * RAD;
  const T = centuries(date);
  const eps = (23.439291111 - 0.0130042 * T) * RAD;
  const phi = lat * RAD;
  const y = Math.cos(ramc);
  const x = -(Math.sin(ramc) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps));
  return norm360(Math.atan2(y, x) / RAD);
}

/** Is the body moving backwards against the stars? (Sun, Moon and nodes never are flagged.) */
function isRetrograde(code, date) {
  if (code === "Su" || code === "Mo") return false;
  const h = 6 * 3_600_000;
  const a = tropicalLongitude(code, new Date(date.getTime() - h));
  const b = tropicalLongitude(code, new Date(date.getTime() + h));
  return ((b - a + 540) % 360) - 180 < 0;
}

/**
 * All sidereal (Lahiri) longitudes for an instant and place.
 * @param {{date: Date, lat: number, lon: number, nodeType?: "mean"|"true"}} p
 */
export function siderealPositions({ date, lat, lon, nodeType = "mean" }) {
  const ayanamsa = lahiriAyanamsa(date);
  const sid = (tropical) => norm360(tropical - ayanamsa);
  const planets = {};
  for (const code of Object.keys(BODIES)) {
    planets[code] = { lon: sid(tropicalLongitude(code, date)), retrograde: isRetrograde(code, date) };
  }
  const rahu = sid(nodeType === "true" ? trueNode(date) : meanNode(date));
  planets.Ra = { lon: rahu, retrograde: false };
  planets.Ke = { lon: norm360(rahu + 180), retrograde: false };
  return { ayanamsa, ascendant: sid(tropicalAscendant(date, lat, lon)), planets };
}
