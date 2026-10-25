import { configError } from "../llm/errors.js";

const plain = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/**
 * Look up a place name with the free Open-Meteo geocoding service. It returns latitude, longitude
 * and the IANA time zone, which is everything needed for the chart.
 *
 * The service matches the place NAME only, so "Chennai, Tamil Nadu" finds nothing if sent as is.
 * We search for the part before the first comma and use the rest ("Tamil Nadu", "India") to pick
 * the right match from the results.
 *
 * (Free for non-commercial use; check their terms or switch provider before a commercial launch.)
 */
export async function geocode(query, fetchFn = fetch) {
  const parts = query.split(",").map((s) => s.trim()).filter(Boolean);
  const name = parts[0] ?? "";
  const qualifiers = parts.slice(1).map(plain);
  if (name.length < 2) return [];

  const count = qualifiers.length ? 25 : 8;
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=${count}&language=en&format=json`;
  const res = await fetchFn(url);
  if (!res.ok) throw configError("The place search is unavailable right now. Please try again.");
  const data = await res.json();

  let results = (data.results ?? []).map((r) => ({
    place: {
      label: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
      latitude: r.latitude,
      longitude: r.longitude,
      timezone: r.timezone,
    },
    haystack: plain([r.name, r.admin1, r.admin2, r.admin3, r.country, r.country_code].filter(Boolean).join(" ")),
  }));

  if (qualifiers.length) {
    const matched = results.filter((r) => qualifiers.every((q) => r.haystack.includes(q)));
    if (matched.length) results = matched; // otherwise keep everything so the user can still choose
  }
  return results.slice(0, 8).map((r) => r.place);
}
