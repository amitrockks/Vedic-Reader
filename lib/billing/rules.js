import { createHash } from "node:crypto";

/** Credits and sign-in are required only when PAYWALL=on, so the app works without accounts by default. */
export const paywallOn = (env = process.env) => env.PAYWALL === "on";

/** Identifies "this person's chart" for payment purposes. Changing any birth detail is a new reading. */
export function readingKey(input) {
  const { d1, d9, birth, gender, positions } = input;
  return createHash("sha256").update(JSON.stringify({ d1, d9, birth, gender, positions })).digest("hex").slice(0, 32);
}

/** Sign-in is required for anything that calls the AI when credits are on, or when REQUIRE_LOGIN=on. */
export const loginRequired = (env = process.env) => paywallOn(env) || env.REQUIRE_LOGIN === "on";

/**
 * Free first part of a reading for visitors who are not signed in (part 1 only), so they see something personal before an account.
 * On whenever sign-in is required, unless TEASER=off. Limited per connection and per day overall to protect the AI bill.
 */
export const teaserOn = (env = process.env) => loginRequired(env) && env.TEASER !== "off";
export const teaserLimits = (env = process.env) => ({
  perIp: Number(env.TEASER_PER_IP) > 0 ? Number(env.TEASER_PER_IP) : 3,
  daily: Number(env.TEASER_DAILY) > 0 ? Number(env.TEASER_DAILY) : 300,
});

/** Most readings and follow-up questions one account may use per day (protects the AI bill). */
export const dailyLimits = (env = process.env) => ({
  readings: Number(env.DAILY_READINGS) > 0 ? Number(env.DAILY_READINGS) : 5,
  questions: Number(env.DAILY_QUESTIONS) > 0 ? Number(env.DAILY_QUESTIONS) : 60,
  extracts: Number(env.DAILY_EXTRACTS) > 0 ? Number(env.DAILY_EXTRACTS) : 10,
});

/**
 * Free preview: how many parts of the reading (1-3, of 4) a signed-in account gets free; the rest cost a reading credit.
 * 0 = no preview (a reading is paid for as a whole). Only applies when credits are on.
 */
export const previewParts = (env = process.env) => {
  const n = Math.floor(Number(env.PREVIEW_PARTS));
  return paywallOn(env) && n >= 1 && n <= 3 ? n : 0;
};

/** How many parts of a reading are written at the same time (1-4). All four is fastest; lower it if the AI's per-minute limit is hit. */
export const partsAtOnce = (env = process.env) => Math.min(4, Math.max(1, Math.floor(Number(env.PARTS_AT_ONCE)) || 4));
