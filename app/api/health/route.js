import { getStore } from "../../../lib/store/file-store.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Used by the host to decide whether this server is working: it must be able to reach the database.
export async function GET() {
  try {
    await getStore().ping();
    return Response.json({ ok: true });
  } catch (e) {
    console.error("health", e);
    return Response.json({ ok: false }, { status: 503 });
  }
}
