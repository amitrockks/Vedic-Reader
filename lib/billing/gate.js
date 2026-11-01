// Who may use the AI, and what it costs. Off unless PAYWALL=on, so the app keeps working without accounts.
import { randomUUID } from "node:crypto";
import { paywallOn, readingKey } from "./rules.js";
import { currentUser } from "../auth/current-user.js";
import { getBilling } from "./index.js";
import { getStore } from "../store/file-store.js";

export { paywallOn, readingKey };

const deny = (status, code, error) => Response.json({ error, code }, { status });
export const needSignIn = () => deny(401, "signin", "Sign in to get your reading.");
export const needCredits = (what) =>
  deny(402, "payment", what === "question" ? "You have no follow-up questions left. Buy more to keep asking." : "You have no reading credits left. Buy a reading to continue.");

/**
 * Run the AI call for a chat request if the account may. `run()` returns the streaming Response.
 * Returns a ready error Response when not allowed.
 */
export async function guardedChat({ input, part, fresh, followUp, run }) {
  const user = await currentUser();
  if (!user) return needSignIn();
  const billing = getBilling();
  if (!(await billing.hasReading(user.id, readingKey(input)))) return needCredits("reading");
  if (followUp) {
    const r = await billing.withCharge({ userId: user.id, unit: "question", ref: `q:${randomUUID()}`, fn: run });
    if (r.ok) return r.result;
    if (r.reason === "insufficient") return needCredits("question");
    return deny(429, "limit", "You have reached today's limit. Try again tomorrow.");
  }
  if (fresh && !(await getStore().hit(`fresh:${user.id}`, 3, 24 * 3600_000)).ok) {
    return deny(429, "limit", "You can write a fresh reading 3 times a day. Your saved reading is still available.");
  }
  return run();
}
