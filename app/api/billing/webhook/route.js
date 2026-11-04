import { getBilling } from "../../../../lib/billing/index.js";

export const runtime = "nodejs";

// Called by Razorpay, not by a browser: no cookies, no Origin. The signature is the proof.
export async function POST(request) {
  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  let r;
  try {
    r = await getBilling().handleWebhook(raw, signature);
  } catch (e) {
    console.error("billing webhook: error", e);
    return Response.json({ error: "Server error" }, { status: 500 }); // Razorpay will retry
  }
  // One line per call so it shows up in the host's logs (no secrets or personal data).
  const outcome = r.ok ? (r.ignored ? "ignored (not payment.captured)" : r.duplicate ? "already credited" : "credited") : r.error;
  console.log(`billing webhook: ${outcome}${signature ? "" : " (no signature header)"}`);
  if (!r.ok && r.error === "bad_signature") return Response.json({ error: "Invalid signature" }, { status: 400 });
  // Always answer 200 for a genuine call so Razorpay stops retrying (a repeat is harmless: credits are added once).
  return Response.json({ ok: true });
}
