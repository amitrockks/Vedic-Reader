import { currentUser } from "../../../../lib/auth/current-user.js";
import { sameOrigin } from "../../../../lib/auth/csrf.js";
import { ReadingInput } from "../../../../lib/context.js";
import { loginRequired, needCredits, needSignIn, paywallOn, previewParts, readingKey, startFreeReading } from "../../../../lib/billing/gate.js";
import { getBilling } from "../../../../lib/billing/index.js";

export const runtime = "nodejs";

/** Pay one reading credit for this chart (free if already paid for it). Called before the reading is written. */
export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  if (!loginRequired()) return Response.json({ ok: true, already: true });
  const user = await currentUser();
  if (!user) return needSignIn();
  const raw = await request.json().catch(() => null);
  const parsed = ReadingInput.safeParse(raw);
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  // "preview" starts the free first part of the reading; anything else pays for the whole reading.
  if (!paywallOn() || (raw?.scope === "preview" && previewParts())) {
    const free = await startFreeReading(user.id, readingKey(parsed.data));
    return free.ok ? Response.json({ ok: true, already: free.already }) : Response.json({ error: "You have reached today's limit. Try again tomorrow.", code: "limit" }, { status: 429 });
  }
  const r = await getBilling().unlockReading(user.id, readingKey(parsed.data));
  if (r.ok) return Response.json({ ok: true, already: r.already, balance: r.balance });
  if (r.reason === "insufficient") return needCredits("reading");
  return Response.json({ error: "You have reached today's limit. Try again tomorrow.", code: "limit" }, { status: 429 });
}
