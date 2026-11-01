import { createHash } from "node:crypto";

/** Credits and sign-in are required only when PAYWALL=on, so the app works without accounts by default. */
export const paywallOn = (env = process.env) => env.PAYWALL === "on";

/** Identifies "this person's chart" for payment purposes. Changing any birth detail is a new reading. */
export function readingKey(input) {
  const { d1, d9, birth, gender, positions } = input;
  return createHash("sha256").update(JSON.stringify({ d1, d9, birth, gender, positions })).digest("hex").slice(0, 32);
}
