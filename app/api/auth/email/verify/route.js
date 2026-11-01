import { verifyEmailLogin } from "../../../../../lib/auth/service.js";
import { startSession } from "../../../../../lib/auth/current-user.js";
import { sameOrigin } from "../../../../../lib/auth/csrf.js";
import { getBilling } from "../../../../../lib/billing/index.js";
import { getStore } from "../../../../../lib/store/file-store.js";

export const runtime = "nodejs";

export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const user = await verifyEmailLogin({ store: getStore(), token: body.token });
  if (!user) return Response.json({ error: "This sign-in link has expired or was already used. Request a new one." }, { status: 400 });
  await getBilling().grantSignupCredits(user.id);
  await startSession(user.id);
  return Response.json({ ok: true });
}
