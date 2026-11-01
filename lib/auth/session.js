// Signed session cookie: a short JWT (HS256) holding only the user id. The user is looked up on every
// request, so deleting an account ends its sessions immediately.
import { SignJWT, jwtVerify } from "jose";
import { configError } from "../llm/errors.js";

export const SESSION_COOKIE = "kr_session";
export const SESSION_DAYS = 30;
const enc = new TextEncoder();

let warned = false;
function secretKey(env = process.env) {
  const s = env.AUTH_SECRET;
  if (s && s.length >= 32) return enc.encode(s);
  if (env.NODE_ENV === "production") {
    throw configError("AUTH_SECRET must be set to a random string of at least 32 characters. Generate one with: openssl rand -base64 32");
  }
  if (!warned) {
    warned = true;
    console.warn("AUTH_SECRET is not set; using a development secret. Set AUTH_SECRET in .env.local before deploying.");
  }
  return enc.encode("development-only-secret-do-not-use-in-production");
}

export async function signSession(userId, { env = process.env, nowSeconds = Math.floor(Date.now() / 1000), days = SESSION_DAYS } = {}) {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + days * 86400)
    .sign(secretKey(env));
}

/** The user id inside a valid, unexpired session token, or null. */
export async function readSession(token, { env = process.env, now = new Date() } = {}) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(env), { algorithms: ["HS256"], currentDate: now });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

/** Short-lived signed value for the Google sign-in round trip (state, nonce, PKCE verifier). */
export async function signOAuthState(values, { env = process.env, nowSeconds = Math.floor(Date.now() / 1000) } = {}) {
  return new SignJWT({ ...values }).setProtectedHeader({ alg: "HS256" }).setIssuedAt(nowSeconds).setExpirationTime(nowSeconds + 600).sign(secretKey(env));
}
export async function readOAuthState(token, { env = process.env, now = new Date() } = {}) {
  if (!token) return null;
  try {
    return (await jwtVerify(token, secretKey(env), { algorithms: ["HS256"], currentDate: now })).payload;
  } catch {
    return null;
  }
}

export const cookieOptions = (env = process.env, maxAgeSeconds = SESSION_DAYS * 86400) => ({
  httpOnly: true,
  sameSite: "lax",
  secure: env.NODE_ENV === "production",
  path: "/",
  maxAge: maxAgeSeconds,
});
