import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../lib/store/file-store.js";
import { createBilling } from "../lib/billing/service.js";
import { createFakeProvider } from "../lib/billing/providers.js";
import { PRODUCTS } from "../lib/billing/products.js";

const setup = (limits) => {
  const store = createStore({ path: ":memory:" });
  const billing = createBilling({ store, provider: createFakeProvider(), limits });
  stores.set(billing, store);
  return { store, billing };
};
const stores = new WeakMap();
const signUp = (billing, email = "a@x.com") => stores.get(billing).upsertUserByEmail(email);
const buy = async (billing, user, productId) => {
  const co = await billing.startCheckout(user.id, productId);
  const ev = await billing.handlePaymentEvent({ providerRef: co.payment.providerRef, status: "paid", amountPaise: co.payment.amountPaise });
  return { co, ev };
};

test("buying a pack adds the questions, and the order keeps the prices it was bought at", async () => {
  const { billing } = setup();
  const user = await signUp(billing);
  const { co, ev } = await buy(billing, user, "questions_5");
  assert.match(co.payUrl, /^https:\/\/pay\.invalid\//);
  assert.equal(co.payment.amountPaise, PRODUCTS.questions_5.amountPaise);
  assert.equal(ev.ok, true);
  assert.equal((await billing.balance(user.id)).question, 5);
  assert.deepEqual(await billing.startCheckout(user.id, "nope"), { ok: false, error: "unknown_product" });
});

test("using a question costs one credit; with none left it says so and the AI is never called", async () => {
  const { billing } = setup();
  const user = await signUp(billing);
  let calls = 0;
  const run = (ref) => billing.withCharge({ userId: user.id, unit: "question", ref, fn: async () => (calls++, "answer") });
  const none = await run("m0");
  assert.deepEqual([none.ok, none.reason, calls], [false, "insufficient", 0]);
  await buy(billing, user, "questions_5");
  const ok = await run("m1");
  assert.deepEqual([ok.ok, ok.result, ok.balance.question], [true, "answer", 4]);
  assert.equal(calls, 1);
});

test("if the AI call fails the credit is given back, once", async () => {
  const { billing, store } = setup();
  const user = await signUp(billing);
  await buy(billing, user, "reading");
  await assert.rejects(billing.withCharge({ userId: user.id, unit: "reading", ref: "m1", fn: async () => { throw new Error("Gemini busy"); } }), /Gemini busy/);
  assert.equal((await billing.balance(user.id)).reading, 1);
  const reasons = (await store.ledger(user.id)).map((e) => e.reason);
  assert.deepEqual(reasons, ["purchase", "use", "refund"]);
});

test("a retried WhatsApp message (same ref) is neither charged nor answered twice", async () => {
  const { billing } = setup();
  const user = await signUp(billing);
  await buy(billing, user, "questions_5");
  let calls = 0;
  const run = () => billing.withCharge({ userId: user.id, unit: "question", ref: "wamid.ABC", fn: async () => (calls++, "x") });
  assert.equal((await run()).ok, true);
  assert.deepEqual(await run(), { ok: false, reason: "duplicate" });
  assert.equal(calls, 1);
  assert.equal((await billing.balance(user.id)).question, 4);
});

test("daily limits stop a user even if they have credits", async () => {
  const { billing } = setup({ questionsPerDay: 2 });
  const user = await signUp(billing);
  await buy(billing, user, "questions_20");
  const run = (i) => billing.withCharge({ userId: user.id, unit: "question", ref: `m${i}`, fn: async () => "x" });
  assert.equal((await run(1)).ok, true);
  assert.equal((await run(2)).ok, true);
  const third = await run(3);
  assert.deepEqual([third.ok, third.reason], [false, "rate_limited"]);
  assert.equal((await billing.balance(user.id)).question, 18); // the blocked one was not charged
});

test("readings and questions are separate balances", async () => {
  const { billing } = setup();
  const user = await signUp(billing);
  await buy(billing, user, "reading");
  assert.deepEqual(await billing.balance(user.id), { reading: 1, question: 0 });
  const q = await billing.withCharge({ userId: user.id, unit: "question", ref: "q1", fn: async () => "x" });
  assert.equal(q.reason, "insufficient");
});

// ---- Razorpay ----
import { createHmac } from "node:crypto";
import { createRazorpayProvider } from "../lib/billing/razorpay.js";
import { createBilling as mkBilling } from "../lib/billing/service.js";
import { createStore as mkStore } from "../lib/store/file-store.js";

const sign = (secret, text) => createHmac("sha256", secret).update(text).digest("hex");
function rzSetup() {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, json: async () => ({ id: `order_${calls.length}` }) };
  };
  const provider = createRazorpayProvider({ keyId: "rzp_test_k", keySecret: "sec", webhookSecret: "whsec", fetchFn });
  const store = mkStore({ path: ":memory:" });
  return { calls, provider, store, billing: mkBilling({ store, provider }) };
}

test("razorpay: order is created server side with the product's price", async () => {
  const { calls, billing, store } = rzSetup();
  const u = await store.upsertUserByEmail("a@x.com");
  const r = await billing.startCheckout(u.id, "reading");
  assert.equal(r.payment.providerRef, "order_1");
  assert.equal(JSON.parse(calls[0].init.body).amount, 9900);
  assert.match(calls[0].init.headers.Authorization, /^Basic /);
});

test("razorpay: checkout confirmation needs a valid signature and the right buyer", async () => {
  const { billing, store } = rzSetup();
  const a = await store.upsertUserByEmail("a@x.com");
  const b = await store.upsertUserByEmail("b@x.com");
  const { payment } = await billing.startCheckout(a.id, "questions_5");
  const good = sign("sec", `${payment.providerRef}|pay_1`);
  assert.equal((await billing.confirmCheckout(a.id, { orderId: payment.providerRef, paymentId: "pay_1", signature: "bad" })).error, "bad_signature");
  assert.equal((await billing.confirmCheckout(a.id, { orderId: payment.providerRef, paymentId: "pay_2", signature: good })).error, "bad_signature");
  assert.equal((await billing.confirmCheckout(b.id, { orderId: payment.providerRef, paymentId: "pay_1", signature: good })).error, "unknown_payment");
  assert.equal((await store.balance(a.id)).question, 0);
  assert.equal((await billing.confirmCheckout(a.id, { orderId: payment.providerRef, paymentId: "pay_1", signature: good })).ok, true);
  await billing.confirmCheckout(a.id, { orderId: payment.providerRef, paymentId: "pay_1", signature: good });
  assert.equal((await store.balance(a.id)).question, 5);
});

test("razorpay: webhook checks signature, amount, and credits once", async () => {
  const { billing, store } = rzSetup();
  const u = await store.upsertUserByEmail("a@x.com");
  const { payment } = await billing.startCheckout(u.id, "questions_5");
  const body = (amount) => JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_9", order_id: payment.providerRef, amount } } } });
  const ok = body(4900);
  assert.equal((await billing.handleWebhook(ok, "wrong")).error, "bad_signature");
  assert.equal((await billing.handleWebhook(body(100), sign("whsec", body(100)))).error, "amount_mismatch");
  assert.equal((await billing.handleWebhook(ok, sign("whsec", ok))).ok, true);
  await billing.handleWebhook(ok, sign("whsec", ok)); // Razorpay retries
  assert.equal((await store.balance(u.id)).question, 5);
  const other = JSON.stringify({ event: "payment.failed", payload: {} });
  assert.deepEqual(await billing.handleWebhook(other, sign("whsec", other)), { ok: true, ignored: true });
});

test("razorpay: webhook is refused when no webhook secret is configured", async () => {
  const provider = createRazorpayProvider({ keyId: "k", keySecret: "s", fetchFn: async () => ({}) });
  assert.equal(provider.parseWebhook("{}", sign("", "{}")), null);
});

test("razorpay: a failed order creation surfaces an error and records nothing", async () => {
  const provider = createRazorpayProvider({ keyId: "k", keySecret: "s", fetchFn: async () => ({ ok: false, json: async () => ({}) }) });
  const store = mkStore({ path: ":memory:" });
  const billing = mkBilling({ store, provider });
  const u = await store.upsertUserByEmail("a@x.com");
  await assert.rejects(billing.startCheckout(u.id, "reading"), /payment/);
  assert.deepEqual(await store.payments(u.id), []);
});
