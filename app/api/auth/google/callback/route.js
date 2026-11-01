import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { exchangeCode, googleConfigured, verifyIdToken } from "../../../../../lib/auth/google.js";
import { readOAuthState } from "../../../../../lib/auth/session.js";
import { loginWithGoogle } from "../../../../../lib/auth/service.js";
import { appUrl, startSession } from "../../../../../lib/auth/current-user.js";
import { getBilling } from "../../../../../lib/billing/index.js";
import { getStore } from "../../../../../lib/store/file-store.js";

export const runtime = "nodejs";

export async function GET(request) {
  const base = appUrl(request);
  const fail = (code) => NextResponse.redirect(`${base}/signin?error=${code}`);
  if (!googleConfigured()) return fail("google_off");
  const url = new URL(request.url);
  const jar = await cookies();
  const saved = await readOAuthState(jar.get("kr_oauth")?.value);
  jar.set("kr_oauth", "", { path: "/api/auth/google", maxAge: 0 });
  const code = url.searchParams.get("code");
  if (url.searchParams.get("error") || !code || !saved || saved.state !== url.searchParams.get("state")) return fail("google_failed");
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const idToken = await exchangeCode({ code, verifier: saved.verifier, clientId, clientSecret: process.env.GOOGLE_CLIENT_SECRET, redirectUri: `${base}/api/auth/google/callback` });
    const { email, name } = await verifyIdToken(idToken, { clientId, nonce: saved.nonce });
    const user = await loginWithGoogle({ store: getStore(), email, name });
    await getBilling().grantSignupCredits(user.id);
    await startSession(user.id);
    return NextResponse.redirect(`${base}/`);
  } catch (e) {
    console.error("google sign-in", e);
    return fail("google_failed");
  }
}
