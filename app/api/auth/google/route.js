import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { authUrl, googleConfigured, newAttempt } from "../../../../lib/auth/google.js";
import { signOAuthState } from "../../../../lib/auth/session.js";
import { appUrl } from "../../../../lib/auth/current-user.js";

export const runtime = "nodejs";

export async function GET(request) {
  const base = appUrl(request);
  if (!googleConfigured()) return NextResponse.redirect(`${base}/signin?error=google_off`);
  const a = newAttempt();
  (await cookies()).set("kr_oauth", await signOAuthState({ state: a.state, nonce: a.nonce, verifier: a.verifier }), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/auth/google", maxAge: 600,
  });
  return NextResponse.redirect(authUrl({ clientId: process.env.GOOGLE_CLIENT_ID, redirectUri: `${base}/api/auth/google/callback`, ...a }));
}
