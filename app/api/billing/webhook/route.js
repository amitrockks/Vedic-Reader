import { getBilling } from "../../../../lib/billing/index.js";

export const runtime = "nodejs";

// Called by Razorpay, not by a browser: no cookies, no Origin. The signature is the proof.
export async function POST(request) {
  const raw = await request.text();
  const r = await getBilling().handleWebhook(raw, request.headers.get("x-razorpay-signature"));
  if (!r.ok && r.error === "bad_signature") return Response.json({ error: "Invalid signature" }, { status: 400 });
  // Always answer 200 for a genuine call so Razorpay stops retrying (a repeat is harmless: credits are added once).
  return Response.json({ ok: true });
}
