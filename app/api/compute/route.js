import { z } from "zod";
import { DateTime } from "luxon";
import { computeCharts } from "../../../lib/astro/compute-chart.js";
import { localToUtc } from "../../../lib/astro/time.js";
import { errorResponse } from "../../../lib/reading.js";
import { getStore } from "../../../lib/store/file-store.js";

export const runtime = "nodejs";

// The ascendant is not well defined near the poles. Everywhere people actually live in India, Europe, the
// Americas, Africa and Australia is far inside this limit.
const MAX_LATITUDE = 66;

const Body = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  place: z.object({
    label: z.string().max(160).optional().default(""),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    timezone: z.string().min(1).max(64).refine((z) => DateTime.local().setZone(z).isValid, "Unknown time zone"),
  }),
  nodeType: z.enum(["mean", "true"]).optional().default("mean"),
});

export async function POST(request) {
  try {
    // Free to use without an account, so a light per-address limit.
    const hit = await getStore().hit(`compute:ip:${(request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown"}`, 120, 60 * 60 * 1000);
    if (!hit.ok) return Response.json({ error: "Too many calculations from this connection. Try again in an hour." }, { status: 429 });
    const parsed = Body.safeParse(await request.json());
    if (!parsed.success) {
      const paths = parsed.error.issues.map((i) => i.path.join("."));
      const message = paths.includes("place.timezone")
        ? "That time zone is not valid. Use a name like Asia/Kolkata."
        : paths.some((p) => p.startsWith("place"))
          ? "Please choose a place (or enter valid coordinates)."
          : "Please enter the date and a 24-hour time (HH:MM or HH:MM:SS).";
      return Response.json({ error: message }, { status: 400 });
    }
    if (Math.abs(parsed.data.place.latitude) > MAX_LATITUDE) {
      return Response.json(
        { error: `Places beyond ${MAX_LATITUDE} degrees north or south are not supported, because the ascendant is not well defined there.` },
        { status: 400 },
      );
    }
    const { date, time, place, nodeType } = parsed.data;
    const { utc, offset, zone } = localToUtc({ date, time, zone: place.timezone });
    const result = computeCharts({ date: utc, lat: place.latitude, lon: place.longitude, nodeType });
    return Response.json({ ...result, birth: { utc: utc.toISOString(), offset, zone } });
  } catch (err) {
    return errorResponse(err);
  }
}
