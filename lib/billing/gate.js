// Who may use the AI, and what it costs. Off unless PAYWALL=on, so the app keeps working without accounts.
import { randomUUID } from "node:crypto";
import { dailyLimits, loginRequired, partsAtOnce, paywallOn, previewParts, readingKey, teaserLimits, teaserOn } from "./rules.js";
import { currentUser } from "../auth/current-user.js";
import { getBilling } from "./index.js";
import { getStore } from "../store/file-store.js";

export { loginRequired, partsAtOnce, paywallOn, previewParts, readingKey, teaserOn };

const deny = (status, code, error) => Response.json({ error, code }, { status });
export const needSignIn = () => deny(401, "signin", "Sign in to get your reading.");
export const needCredits = (what) =>
  deny(402, "payment", what === "question" ? "You have no follow-up questions left. Buy more to keep asking." : "You have no reading credits left. Buy a reading to continue.");

/**
 * Run the AI call for a chat request if the account may. `run()` returns the streaming Response.
 * Returns a ready error Response when not allowed.
 */
export async function guardedChat({ input, part, fresh, followUp, run, ip = "unknown" }) {
  const user = await currentUser();
  if (!user) return part === 1 && !followUp && teaserOn() ? teaserChat({ run, ip }) : needSignIn();
  if (!paywallOn()) return freeChat({ user, input, part, followUp, run });
  const billing = getBilling();
  const preview = previewParts();
  // The free preview parts need no credit (they count as one of the day's readings); the rest need the paid reading.
  if (preview && part && part <= preview && !followUp) return freeChat({ user, input, part, followUp, run });
  if ((!followUp || !preview) && !(await billing.hasReading(user.id, readingKey(input)))) return needCredits("reading");
  if (followUp) {
    const r = await billing.withCharge({ userId: user.id, unit: "question", ref: `q:${randomUUID()}`, fn: ({ refund }) => run({ onInterrupt: refund }) });
    if (r.ok) return r.result;
    if (r.reason === "insufficient") return needCredits("question");
    return deny(429, "limit", "You have reached today's limit. Try again tomorrow.");
  }
  if (fresh && !(await getStore().hit(`fresh:${user.id}`, 3, 24 * 3600_000)).ok) {
    return deny(429, "limit", "You can write a fresh reading 3 times a day. Your saved reading is still available.");
  }
  return run();
}

const DAY = 24 * 3600_000;

/** The free first part for a visitor without an account: a few per connection per day, and a cap on the day's total. */
async function teaserChat({ run, ip }) {
  const store = getStore();
  const { perIp, daily } = teaserLimits();
  const keys = [`teaser:ip:${ip}`, "teaser:all"];
  const limits = [perIp, daily];
  const taken = [];
  for (let i = 0; i < keys.length; i++) {
    if (!(await store.hit(keys[i], limits[i], DAY)).ok) {
      await Promise.all(taken.map((k) => store.unhit(k).catch(() => {})));
      return deny(401, "signin", "Sign in to get your reading. The free first part is limited each day.");
    }
    taken.push(keys[i]);
  }
  // A request that fails, is cut off, or is answered from the saved copy costs nothing.
  const refund = () => Promise.all(taken.map((k) => store.unhit(k).catch(() => {})));
  try {
    const res = await run({ fresh: false, onInterrupt: refund });
    if (!res.ok || res.headers.get("X-Cache") === "hit") await refund();
    return res;
  } catch (err) {
    await refund();
    throw err;
  }
}
const tooMany = () => deny(429, "limit", "You have reached today's limit. Try again tomorrow.");

/** Signed-in but credits are off: free, with a daily cap per account. A reading is 4 part requests, plus room for retries. */
async function freeChat({ user, input, part, followUp, run }) {
  const { readings, questions } = dailyLimits();
  const store = getStore();
  // A reading must have been started (and counted) through "unlock" first; follow-ups on older readings need no such step.
  if ((part || !followUp) && !(await store.peek(readingMarker(user.id, readingKey(input))))) {
    return deny(402, "start", "Please start your reading again from the beginning.");
  }
  const [key, limit] = part || !followUp ? [`free:${user.id}:parts`, readings * 4 + 4] : [`free:${user.id}:questions`, questions];
  if (!(await store.hit(key, limit, DAY)).ok) return tooMany();
  // A request that fails, or is answered from the saved copy, costs the user nothing.
  const refund = () => store.unhit(key).catch(() => {});
  try {
    // An answer that stops part-way (the stream fails after it began) is also refunded.
    const res = await run({ onInterrupt: refund });
    if (!res.ok || res.headers.get("X-Cache") === "hit") await refund();
    return res;
  } catch (err) {
    await refund();
    throw err;
  }
}

/** Run the chart-image reading for a signed-in account (when sign-in is required), with a daily cap. */
export async function guardedExtract(run) {
  if (!loginRequired()) return run();
  const user = await currentUser();
  if (!user) return needSignIn();
  if (!(await getStore().hit(`free:${user.id}:extracts`, dailyLimits().extracts, DAY)).ok) return tooMany();
  return run();
}

export const readingMarker = (userId, key) => `free:${userId}:chart:${key}`;

/**
 * Start a reading while credits are off: counts one of the account's daily readings, once per chart per day.
 * Asking again for the same chart (a retry, "write a fresh reading") is free.
 */
export async function startFreeReading(userId, key) {
  const store = getStore();
  const marker = readingMarker(userId, key);
  if (await store.peek(marker)) return { ok: true, already: true };
  if (!(await store.hit(`free:${userId}:readings`, dailyLimits().readings, DAY)).ok) return { ok: false };
  await store.hit(marker, 1, DAY);
  return { ok: true, already: false };
}
