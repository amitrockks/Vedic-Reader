import test from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../lib/store/file-store.js";
import { createBilling } from "../lib/billing/service.js";
import { createFakeProvider } from "../lib/billing/providers.js";
import { readingKey, paywallOn, loginRequired, dailyLimits, partsAtOnce, previewParts } from "../lib/billing/rules.js";

const setup = () => {
  const store = createStore({ path: ":memory:" });
  return { store, billing: createBilling({ store, provider: createFakeProvider() }) };
};

test("paywall is off unless PAYWALL=on", () => {
  assert.equal(paywallOn({}), false);
  assert.equal(paywallOn({ PAYWALL: "on" }), true);
});

test("readingKey changes with any birth detail and ignores everything else", () => {
  const base = { d1: { a: 1 }, d9: { b: 2 }, birth: { date: "1990-01-01", time: "10:00" }, gender: "male", positions: [1] };
  assert.equal(readingKey(base), readingKey({ ...base }));
  assert.notEqual(readingKey(base), readingKey({ ...base, birth: { date: "1990-01-01", time: "10:01" } }));
  assert.notEqual(readingKey(base), readingKey({ ...base, gender: "female" }));
});

test("signup credits are granted once", async () => {
  const { store, billing } = setup();
  const u = await store.upsertUserByEmail("a@x.com");
  await billing.grantSignupCredits(u.id, { readings: 1, questions: 3 });
  await billing.grantSignupCredits(u.id, { readings: 1, questions: 3 });
  assert.deepEqual(await store.balance(u.id), { reading: 1, question: 3 });
});

test("unlocking a reading costs one credit once, and is free to repeat", async () => {
  const { store, billing } = setup();
  const u = await store.upsertUserByEmail("a@x.com");
  assert.equal((await billing.unlockReading(u.id, "k1")).reason, "insufficient");
  assert.equal(await billing.hasReading(u.id, "k1"), false);
  await billing.grantSignupCredits(u.id, { readings: 1, questions: 0 });
  const first = await billing.unlockReading(u.id, "k1");
  assert.deepEqual([first.ok, first.already, first.balance.reading], [true, false, 0]);
  const again = await billing.unlockReading(u.id, "k1");
  assert.deepEqual([again.ok, again.already, again.balance.reading], [true, true, 0]);
  assert.equal(await billing.hasReading(u.id, "k1"), true);
  assert.equal((await billing.unlockReading(u.id, "k2")).reason, "insufficient"); // a different chart needs a new credit
});

test("a paid reading belongs to the account that paid", async () => {
  const { store, billing } = setup();
  const a = await store.upsertUserByEmail("a@x.com");
  const b = await store.upsertUserByEmail("b@x.com");
  await billing.grantSignupCredits(a.id, { readings: 1, questions: 0 });
  await billing.unlockReading(a.id, "k");
  assert.equal(await billing.hasReading(b.id, "k"), false);
});

test("follow-up questions are charged and refunded when the AI call fails", async () => {
  const { store, billing } = setup();
  const u = await store.upsertUserByEmail("a@x.com");
  await billing.grantSignupCredits(u.id, { readings: 0, questions: 1 });
  await assert.rejects(billing.withCharge({ userId: u.id, unit: "question", ref: "q:1", fn: async () => { throw new Error("busy"); } }));
  assert.equal((await store.balance(u.id)).question, 1);
  const ok = await billing.withCharge({ userId: u.id, unit: "question", ref: "q:2", fn: async () => "answer" });
  assert.equal(ok.ok, true);
  assert.equal((await billing.withCharge({ userId: u.id, unit: "question", ref: "q:3", fn: async () => "x" })).reason, "insufficient");
});

test("test payment adds credits once and only for the buyer", async () => {
  const { store, billing } = setup();
  const a = await store.upsertUserByEmail("a@x.com");
  const b = await store.upsertUserByEmail("b@x.com");
  const { payment } = await billing.startCheckout(a.id, "questions_5");
  assert.equal((await billing.confirmFakePayment(b.id, payment.providerRef)).error, "unknown_payment");
  assert.equal((await billing.confirmFakePayment(a.id, payment.providerRef)).ok, true);
  await billing.confirmFakePayment(a.id, payment.providerRef);
  assert.equal((await store.balance(a.id)).question, 5);
});

test("sign-in is required when credits are on or REQUIRE_LOGIN=on", () => {
  assert.equal(loginRequired({}), false);
  assert.equal(loginRequired({ REQUIRE_LOGIN: "on" }), true);
  assert.equal(loginRequired({ PAYWALL: "on" }), true);
  assert.equal(loginRequired({ REQUIRE_LOGIN: "off" }), false);
});

test("daily limits have safe defaults and ignore bad values", () => {
  assert.deepEqual(dailyLimits({}), { readings: 5, questions: 60, extracts: 10 });
  assert.deepEqual(dailyLimits({ DAILY_READINGS: "2", DAILY_QUESTIONS: "x", DAILY_EXTRACTS: "-3" }), { readings: 2, questions: 60, extracts: 10 });
});

test("PARTS_AT_ONCE defaults to all four and stays within 1-4", () => {
  assert.equal(partsAtOnce({}), 4);
  assert.equal(partsAtOnce({ PARTS_AT_ONCE: "2" }), 2);
  assert.equal(partsAtOnce({ PARTS_AT_ONCE: "9" }), 4);
  assert.equal(partsAtOnce({ PARTS_AT_ONCE: "0" }), 4);
  assert.equal(partsAtOnce({ PARTS_AT_ONCE: "abc" }), 4);
});

test("free preview applies only with credits on and a valid PREVIEW_PARTS (1-3)", () => {
  assert.equal(previewParts({}), 0);
  assert.equal(previewParts({ PAYWALL: "on" }), 0);
  assert.equal(previewParts({ PAYWALL: "on", PREVIEW_PARTS: "2" }), 2);
  assert.equal(previewParts({ PREVIEW_PARTS: "2" }), 0); // credits off: everything is free anyway
  assert.equal(previewParts({ PAYWALL: "on", PREVIEW_PARTS: "4" }), 0);
  assert.equal(previewParts({ PAYWALL: "on", PREVIEW_PARTS: "0" }), 0);
});
