import { currentUser } from "../../../../lib/auth/current-user.js";
import { sameOrigin } from "../../../../lib/auth/csrf.js";
import { getBilling } from "../../../../lib/billing/index.js";
import { getProduct } from "../../../../lib/billing/products.js";
import { needSignIn } from "../../../../lib/billing/gate.js";

export const runtime = "nodejs";

export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const user = await currentUser();
  if (!user) return needSignIn();
  const billing = getBilling();
  const body = await request.json().catch(() => ({}));
  const wantsPayPal = body.provider === "paypal";
  if (wantsPayPal && !billing.providers?.paypal) return Response.json({ error: "PayPal is not set up yet." }, { status: 503 });
  // Without Razorpay keys only fake test payments are possible, and never in production.
  if (!wantsPayPal && !billing.provider.keyId && process.env.NODE_ENV === "production") return Response.json({ error: "Payments are not set up yet." }, { status: 503 });
  try {
    const r = await billing.startCheckout(user.id, body.product, wantsPayPal ? "paypal" : undefined);
    if (!r.ok) return Response.json({ error: "Unknown product." }, { status: 400 });
    const { payment } = r;
    if (wantsPayPal) return Response.json({ paypal: true, orderId: payment.providerRef });
    return Response.json(
      billing.provider.keyId
        ? { razorpay: true, keyId: billing.provider.keyId, providerRef: payment.providerRef, amountPaise: payment.amountPaise, currency: payment.currency, title: getProduct(payment.product)?.title }
        : { providerRef: payment.providerRef, testMode: true },
    );
  } catch (e) {
    console.error("checkout", e);
    return Response.json({ error: "Could not start the payment. Please try again." }, { status: 502 });
  }
}
