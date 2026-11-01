// Sign-in rules on top of the store. Routes call only these.
import { LOGIN_LINK_MINUTES, hashToken, newLoginToken, normalizeEmail, sendLoginEmail } from "./email.js";

const HOUR = 3600_000;

/**
 * Start an email sign-in. The reply never reveals whether the address already has an account.
 * @returns {{ok:true, devLink?:string} | {ok:false, error:"invalid_email"|"rate_limited"}}
 */
export async function requestEmailLogin({ store, email: input, ip = "unknown", appUrl, send = sendLoginEmail, now = Date.now }) {
  const email = normalizeEmail(input);
  if (!email) return { ok: false, error: "invalid_email" };
  // Limits keep the sign-in form from being used to flood someone's inbox or to guess tokens.
  const byEmail = await store.hit(`login:email:${email}`, 5, HOUR);
  const byIp = await store.hit(`login:ip:${ip}`, 20, HOUR);
  if (!byEmail.ok || !byIp.ok) return { ok: false, error: "rate_limited" };
  const { token, tokenHash } = newLoginToken();
  await store.createLoginToken({ tokenHash, email, expiresAt: now() + LOGIN_LINK_MINUTES * 60_000 });
  const result = await send({ to: email, link: `${appUrl}/auth/verify?token=${token}` });
  return result.devLink ? { ok: true, devLink: result.devLink } : { ok: true };
}

/** Use a sign-in link token. Returns the account, or null if the link is unknown, used or expired. */
export async function verifyEmailLogin({ store, token }) {
  if (typeof token !== "string" || token.length < 20 || token.length > 200) return null;
  const email = await store.consumeLoginToken(hashToken(token));
  return email ? store.upsertUserByEmail(email) : null;
}

/** Account for an email Google has verified. */
export const loginWithGoogle = ({ store, email, name }) => store.upsertUserByEmail(email, { name });
