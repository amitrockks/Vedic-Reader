import { ReadingInput } from "../../../lib/context.js";
import { FIRST_MESSAGE, streamReading, errorResponse } from "../../../lib/reading.js";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request) {
  try {
    const parsed = ReadingInput.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Chart or birth details are incomplete." }, { status: 400 });
    return streamReading(parsed.data, [{ role: "user", content: FIRST_MESSAGE }]);
  } catch (err) {
    return errorResponse(err);
  }
}
