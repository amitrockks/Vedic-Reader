// A tiny, private funnel counter. It counts page visits per day and per source, and nothing about who the visitor is:
// no cookies, no IP address stored, no tracking ids. It only answers "how many people got to each step?".
// Counts live in the same counters table the rate limits use, and expire after 120 days.

export const EVENTS = ["visit", "match_view", "signin_view", "store_view", "chart3d_view"];
export const SOURCES = ["ig", "yt", "fb", "wa", "x", "direct", "other"];
const KEEP_MS = 120 * 24 * 3600_000;

const day = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Count one event. Unknown events are ignored and unknown sources are filed under "other", so nobody can create endless keys. */
export async function record(store, { event, src, ip }) {
  if (!EVENTS.includes(event)) return false;
  const source = SOURCES.includes(src) ? src : "other";
  const limit = await store.hit(`track:ip:${ip}`, 200, 3600_000); // a stuck page or a script cannot flood the counts
  if (!limit.ok) return false;
  await store.hit(`evt:${event}:${source}:${day(Date.now())}`, Number.MAX_SAFE_INTEGER, KEEP_MS);
  return true;
}

/** Totals for the last `days` days: { visit: { total, bySource }, ... } plus what the database knows (accounts, readers, checkouts, paid). */
export async function funnel(store, days) {
  const since = Date.now() - days * 24 * 3600_000;
  const from = day(since);
  const counters = await store.counters("evt:");
  const steps = Object.fromEntries(EVENTS.map((e) => [e, { total: 0, bySource: {} }]));
  for (const [key, count] of Object.entries(counters)) {
    const [, event, source, date] = key.split(":");
    if (!steps[event] || date < from) continue;
    steps[event].total += count;
    steps[event].bySource[source] = (steps[event].bySource[source] ?? 0) + count;
  }
  return { days, steps, ...(await store.funnelCounts(since)) };
}
