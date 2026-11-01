// Sign in with Google: OpenID Connect authorization-code flow with PKCE, state and nonce.
import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
let remoteJwks;

export const googleConfigured = (env = process.env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

/** Random values for one sign-in attempt. The verifier stays with us; only its hash goes to Google. */
export function newAttempt() {
  const verifier = randomBytes(32).toString("base64url");
  return {
    state: randomBytes(16).toString("base64url"),
    nonce: randomBytes(16).toString("base64url"),
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
}

export function authUrl({ clientId, redirectUri, state, nonce, challenge }) {
  const u = new URL(AUTH_URL);
  u.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return u.toString();
}

/** Trade the one-time code for tokens (done server to server, with the client secret). */
export async function exchangeCode({ code, verifier, clientId, clientSecret, redirectUri }, fetchFn = fetch) {
  const res = await fetchFn(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code", code_verifier: verifier }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.id_token) throw new Error("Google did not accept the sign-in. Please try again.");
  return body.id_token;
}

/** Check the signature, issuer, audience, expiry, nonce and that Google verified the email. */
export async function verifyIdToken(idToken, { clientId, nonce, jwks = (remoteJwks ??= createRemoteJWKSet(new URL(JWKS_URL))) }) {
  const { payload } = await jwtVerify(idToken, jwks, { issuer: ["https://accounts.google.com", "accounts.google.com"], audience: clientId });
  if (payload.nonce !== nonce) throw new Error("Sign-in check failed (nonce). Please try again.");
  if (payload.email_verified !== true || typeof payload.email !== "string") throw new Error("Your Google email is not verified.");
  return { email: payload.email.toLowerCase(), name: typeof payload.name === "string" ? payload.name : null };
}
