import { z } from "zod";
import { DateTime } from "luxon";
import { computeCharts } from "../../../lib/astro/compute-chart.js";
import { localToUtc } from "../../../lib/astro/time.js";
import { errorResponse } from "../../../lib/reading.js";

export const runtime = "nodejs";

const Body = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  place: z.object({
    label: z.string().max(160).optional().default(""),
    latitude: z.number().min(-66).max(66), // the ascendant is not well defined near the poles
    longitude: z.number().min(-180).max(180),
    timezone: z.string().min(1).max(64).refine((z) => DateTime.local().setZone(z).isValid, "Unknown time zone"),
  }),
  nodeType: z.enum(["mean", "true"]).optional().default("mean"),
});

export async function POST(request) {
  try {
    const parsed = Body.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json({ error: "Please enter the date, a 24-hour time (HH:MM) and choose a place." }, { status: 400 });
    }
    const { date, time, place, nodeType } = parsed.data;
    const { utc, offset, zone } = localToUtc({ date, time, zone: place.timezone });
    const result = computeCharts({ date: utc, lat: place.latitude, lon: place.longitude, nodeType });
    return Response.json({ ...result, birth: { utc: utc.toISOString(), offset, zone } });
  } catch (err) {
    return errorResponse(err);
  }
}
