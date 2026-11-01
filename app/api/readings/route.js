import { currentUser } from "../../../lib/auth/current-user.js";
import { sameOrigin } from "../../../lib/auth/csrf.js";
import { getStore } from "../../../lib/store/file-store.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_BYTES = 1_500_000;

export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  return Response.json({ readings: await getStore().listReadings(user.id) });
}

export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  const raw = await request.text();
  if (raw.length > MAX_BYTES) return Response.json({ error: "Reading too large" }, { status: 413 });
  let body;
  try { body = JSON.parse(raw); } catch { body = null; }
  if (!body || typeof body.key !== "string" || !body.key || body.key.length > 200 || typeof body.title !== "string" || typeof body.data !== "object" || !body.data) {
    return Response.json({ error: "Invalid reading" }, { status: 400 });
  }
  const saved = await getStore().saveReading(user.id, { key: body.key, title: body.title.slice(0, 200), data: body.data });
  return Response.json({ reading: saved });
}
