// Sign in with an emailed one-time link. Only a hash of the token is stored.
import { createHash, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { configError } from "../llm/errors.js";

export const LOGIN_LINK_MINUTES = 15;

/**
 * Whether email sign-in can work: an email server is set up (SMTP_URL), or this is development, where the link is shown on screen.
 * EMAIL_SIGNIN=off turns it off even then. When this is false the sign-in page hides the email box.
 */
export const emailSignInOn = (env = process.env) =>
  env.EMAIL_SIGNIN !== "off" && (Boolean(env.SMTP_URL) || env.NODE_ENV !== "production");
export const hashToken = (token) => createHash("sha256").update(token).digest("hex");
export const newLoginToken = () => {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
};

/** Lower-cased address, or null if it does not look like an email. */
export function normalizeEmail(input) {
  const e = String(input ?? "").trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

/**
 * Send the sign-in link. With SMTP_URL set it sends a real email. Without it (development only) the link is
 * printed to the server console and returned, so the whole flow can be tried locally.
 */
export async function sendLoginEmail({ to, link }, { env = process.env, transport } = {}) {
  const subject = "Your Vedic Reader sign-in link";
  const text = `Open this link to sign in (valid for ${LOGIN_LINK_MINUTES} minutes, works once):\n\n${link}\n\nIf you did not ask for this, ignore this email.`;
  if (env.SMTP_URL || transport) {
    const t = transport ?? nodemailer.createTransport(env.SMTP_URL);
    await t.sendMail({ from: env.EMAIL_FROM || "Vedic Reader <no-reply@localhost>", to, subject, text, html: `<p>Open this link to sign in (valid for ${LOGIN_LINK_MINUTES} minutes, works once):</p><p><a href="${link}">Sign in to Vedic Reader</a></p><p>If you did not ask for this, ignore this email.</p>` });
    return { sent: true };
  }
  if (env.NODE_ENV === "production") throw configError("Email sending is not set up. Set SMTP_URL and EMAIL_FROM.");
  console.log(`\nSign-in link for ${to} (development, no SMTP_URL set):\n${link}\n`);
  return { sent: false, devLink: link };
}
