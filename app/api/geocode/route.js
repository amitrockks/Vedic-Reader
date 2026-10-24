import { geocode } from "../../../lib/astro/geocode.js";
import { errorResponse } from "../../../lib/reading.js";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const q = new URL(request.url).searchParams.get("q") ?? "";
    if (q.length > 100) return Response.json({ error: "Place name is too long." }, { status: 400 });
    return Response.json({ places: await geocode(q) });
  } catch (err) {
    return errorResponse(err);
  }
}
