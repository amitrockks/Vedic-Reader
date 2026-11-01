import { currentUser } from "../../../../lib/auth/current-user.js";
import { sameOrigin } from "../../../../lib/auth/csrf.js";
import { getBilling } from "../../../../lib/billing/index.js";
import { needSignIn } from "../../../../lib/billing/gate.js";

export const runtime = "nodejs";

/** Test payments only: marks a test order as paid. Not available in production. */
export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  if (process.env.NODE_ENV === "production") return Response.json({ error: "Not found" }, { status: 404 });
  const user = await currentUser();
  if (!user) return needSignIn();
  const body = await request.json().catch(() => ({}));
  const r = await getBilling().confirmFakePayment(user.id, String(body.providerRef ?? ""));
  if (!r.ok) return Response.json({ error: "Unknown order." }, { status: 400 });
  return Response.json({ ok: true, balance: await getBilling().balance(user.id) });
}
