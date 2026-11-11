import { z } from "zod";
import { DateTime } from "luxon";
import { computeCharts } from "../../../lib/astro/compute-chart.js";
import { localToUtc } from "../../../lib/astro/time.js";
import { matchCharts } from "../../../lib/matching.js";
import { clientIp } from "../../../lib/auth/current-user.js";
import { sameOrigin } from "../../../lib/auth/csrf.js";
import { getStore } from "../../../lib/store/file-store.js";
import { errorResponse } from "../../../lib/reading.js";

export const runtime = "nodejs";

const Person = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  place: z.object({
    label: z.string().max(160).optional().default(""),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    timezone: z.string().min(1).max(64).refine((z) => DateTime.local().setZone(z).isValid, "Unknown time zone"),
  }),
});
const Body = z.object({ groom: Person, bride: Person });

const HOUR = 60 * 60 * 1000;

// Free to use, so a light per-address limit keeps one visitor from hammering it.
export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  try {
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Please enter a date, a 24-hour time and a place for both people." }, { status: 400 });
    const hit = await getStore().hit(`match:ip:${clientIp(request)}`, 60, HOUR);
    if (!hit.ok) return Response.json({ error: "Too many matches from this connection. Try again in an hour." }, { status: 429 });

    const positions = {};
    const summaries = {};
    for (const who of ["groom", "bride"]) {
      const { date, time, place } = parsed.data[who];
      if (Math.abs(place.latitude) > 66) return Response.json({ error: "Places beyond 66 degrees north or south are not supported." }, { status: 400 });
      const { utc } = localToUtc({ date, time, zone: place.timezone });
      const result = computeCharts({ date: utc, lat: place.latitude, lon: place.longitude });
      positions[who] = result.positions;
      summaries[who] = { closeCalls: result.closeCalls.filter((c) => c.body === "The Moon").map((c) => c.message) };
    }
    return Response.json({ ...matchCharts(positions.groom, positions.bride), warnings: { groom: summaries.groom.closeCalls, bride: summaries.bride.closeCalls } });
  } catch (err) {
    return errorResponse(err);
  }
}
