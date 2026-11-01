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
    products: Object.values(PRODUCTS).map(({ id, title, amountPaise, grants }) => ({ id, title, amountPaise, grants })),
  });
}
