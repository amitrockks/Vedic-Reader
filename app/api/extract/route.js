import { extractCharts } from "../../../lib/extract.js";
import { errorResponse } from "../../../lib/reading.js";
import { guardedExtract } from "../../../lib/billing/gate.js";

export const runtime = "nodejs";
export const maxDuration = 60;

const TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(request) {
  try {
    const form = await request.formData();
    const file = form.get("image");
    if (!file || typeof file === "string") return Response.json({ error: "Please attach a chart image." }, { status: 400 });
    if (!TYPES.includes(file.type)) return Response.json({ error: "Use a PNG, JPEG or WebP image." }, { status: 400 });
    if (file.size > MAX_BYTES) return Response.json({ error: "Image is larger than 5 MB." }, { status: 400 });

    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    return await guardedExtract(async () => {
    const results = await extractCharts(base64, file.type);
    return Response.json({
      charts: results.map(({ chart, errors, warnings }) => ({
        name: chart.name,
        lagnaSign: chart.lagnaSign,
        planets: Object.values(chart.byPlanet).map(({ planet, house, degree, retrograde }) => ({ planet, house, degree, retrograde })),
        errors,
        warnings,
      })),
    });
    });
  } catch (err) {
    return errorResponse(err);
  }
}
