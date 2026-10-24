import { configError } from "../llm/errors.js";

/**
 * Look up a place name with the free Open-Meteo geocoding service. It returns latitude, longitude
 * and the IANA time zone, which is everything needed for the chart.
 * (Free for non-commercial use; check their terms or switch provider before a commercial launch.)
 */
export async function geocode(query, fetchFn = fetch) {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`;
  const res = await fetchFn(url);
  if (!res.ok) throw configError("The place search is unavailable right now. Please try again.");
  const data = await res.json();
  return (data.results ?? []).map((r) => ({
    label: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
    latitude: r.latitude,
    longitude: r.longitude,
    timezone: r.timezone,
  }));
}
