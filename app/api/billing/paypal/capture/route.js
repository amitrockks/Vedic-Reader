import { currentUser } from "../../../../../lib/auth/current-user.js";
import { sameOrigin } from "../../../../../lib/auth/csrf.js";
import { getBilling } from "../../../../../lib/billing/index.js";
import { needSignIn } from "../../../../../lib/billing/gate.js";

export const runtime = "nodejs";

// Called by our Store page after the user approves a PayPal order. We capture and verify it here.
export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const user = await currentUser();
  if (!user) return needSignIn();
  const b = await request.json().catch(() => ({}));
  const billing = getBilling();
  let r;
  try {
    r = await billing.confirmPayPal(user.id, String(b.orderId ?? ""));
  } catch (e) {
    console.error("paypal capture", e);
    return Response.json({ error: "We could not reach PayPal to confirm the payment. If money was taken, your credits will appear shortly." }, { status: 502 });
  }
  console.log(`billing paypal: ${r.ok ? (r.duplicate ? "already credited" : "credited") : r.error}`);
  if (!r.ok) {
    const error = r.error === "pending" ? "PayPal is still processing this payment. Your credits will be added once it clears." : "We could not confirm that payment. If money was taken, your credits will appear shortly.";
    return Response.json({ error }, { status: 400 });
  }
  return Response.json({ ok: true, balance: await billing.balance(user.id) });
}
