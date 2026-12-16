import { currentUser } from "../../../lib/auth/current-user.js";
import { paywallOn } from "../../../lib/billing/gate.js";
import { PRODUCTS } from "../../../lib/billing/products.js";
import { getBilling } from "../../../lib/billing/index.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  return Response.json({
    paywall: paywallOn(),
    testMode: getBilling().provider.keyId ? getBilling().provider.keyId.startsWith("rzp_test_") : process.env.NODE_ENV !== "production",
    fake: !getBilling().provider.keyId,
    balance: user ? await getBilling().balance(user.id) : null,
    // The PayPal client id is public by design (the PayPal buttons need it in the browser). The secret never leaves the server.
    paypal: getBilling().providers?.paypal ? { clientId: getBilling().providers?.paypal.clientId, sandbox: getBilling().providers?.paypal.sandbox } : null,
    products: Object.values(PRODUCTS).map(({ id, title, amountPaise, amountUsdCents, grants }) => ({ id, title, amountPaise, amountUsdCents, grants })),
  });
}
