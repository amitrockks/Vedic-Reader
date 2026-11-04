import { currentUser } from "../../../../lib/auth/current-user.js";
import { sameOrigin } from "../../../../lib/auth/csrf.js";
import { getBilling } from "../../../../lib/billing/index.js";
import { needSignIn } from "../../../../lib/billing/gate.js";

export const runtime = "nodejs";

export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const user = await currentUser();
  if (!user) return needSignIn();
  const b = await request.json().catch(() => ({}));
  const billing = getBilling();
  const r = await billing.confirmCheckout(user.id, { orderId: b.razorpay_order_id, paymentId: b.razorpay_payment_id, signature: b.razorpay_signature });
  console.log(`billing verify: ${r.ok ? (r.duplicate ? "already credited" : "credited") : r.error}`);
  if (!r.ok) return Response.json({ error: "We could not confirm that payment. If money was taken, your credits will appear shortly." }, { status: 400 });
  return Response.json({ ok: true, balance: await billing.balance(user.id) });
}
