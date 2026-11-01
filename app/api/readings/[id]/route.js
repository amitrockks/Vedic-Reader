import { currentUser } from "../../../../lib/auth/current-user.js";
import { sameOrigin } from "../../../../lib/auth/csrf.js";
import { getStore } from "../../../../lib/store/file-store.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req, { params }) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  const r = await getStore().getReading(user.id, (await params).id);
  return r ? Response.json({ reading: r }) : Response.json({ error: "Not found" }, { status: 404 });
}

export async function DELETE(request, { params }) {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  const ok = await getStore().deleteReading(user.id, (await params).id);
  return ok ? Response.json({ ok: true }) : Response.json({ error: "Not found" }, { status: 404 });
}
