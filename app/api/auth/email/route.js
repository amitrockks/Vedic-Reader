import { requestEmailLogin } from "../../../../lib/auth/service.js";
import { appUrl, clientIp } from "../../../../lib/auth/current-user.js";
import { sameOrigin } from "../../../../lib/auth/csrf.js";
import { emailSignInOn } from "../../../../lib/auth/email.js";
import { getStore } from "../../../../lib/store/file-store.js";

export const runtime = "nodejs";

export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  if (!emailSignInOn()) return Response.json({ error: "Email sign-in is turned off. Please continue with Google." }, { status: 404 });
  const body = await request.json().catch(() => ({}));
  try {
    const r = await requestEmailLogin({ store: getStore(), email: body.email, ip: clientIp(request), appUrl: appUrl(request) });
    if (!r.ok) {
      return Response.json(
        { error: r.error === "rate_limited" ? "Too many attempts. Try again in an hour." : "Enter a valid email address." },
        { status: r.error === "rate_limited" ? 429 : 400 },
      );
    }
    return Response.json(r);
  } catch (e) {
    console.error("email login", e);
    return Response.json({ error: "Could not send the sign-in email. Please try again." }, { status: 500 });
  }
}
