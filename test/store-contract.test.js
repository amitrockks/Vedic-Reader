// The same behaviour checks run against every store. Postgres runs only when TEST_DATABASE_URL is set,
// e.g. TEST_DATABASE_URL=postgres://postgres@localhost:5432/kundali_test npm test
import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { createStore } from "../lib/store/file-store.js";
import { createPgStore } from "../lib/store/pg-store.js";

const url = process.env.TEST_DATABASE_URL;
const stores = [["file", async (now) => ({ store: createStore({ path: ":memory:", now }) })]];
if (url) {
  stores.push([
    "postgres",
    async (now) => {
      const schema = `t_${randomUUID().replace(/-/g, "")}`;
      const admin = new pg.Pool({ connectionString: url, max: 1 });
      await admin.query(`CREATE SCHEMA ${schema}`);
      await admin.end();
      const pool = new pg.Pool({ connectionString: url, options: `-c search_path=${schema}`, max: 10, types: { getTypeParser: (oid, f) => (oid === 20 ? Number : pg.types.getTypeParser(oid, f)) } });
      return { store: createPgStore({ pool, now }), done: () => pool.end() };
    },
  ]);
}

for (const [name, make] of stores) {
  const t = (title, fn) =>
    test(`[${name}] ${title}`, async () => {
      let clock = 1_000_000;
      const { store, done } = await make(() => clock);
      try {
        await fn(store, { tick: (ms) => (clock += ms) });
      } finally {
        await done?.();
      }
    });

  t("one account per email, name kept once", async (s) => {
    const a = await s.upsertUserByEmail("a@x.com", { name: "Asha" });
    const b = await s.upsertUserByEmail("a@x.com", { name: "Other" });
    assert.equal(a.id, b.id);
    assert.equal(b.name, "Asha");
    assert.notEqual((await s.upsertUserByEmail("c@x.com")).id, a.id);
    assert.equal((await s.getUser(a.id)).email, "a@x.com");
    assert.equal(await s.getUser("nope"), null);
    assert.equal(await s.getUser(randomUUID()), null);
  });

  t("credits: idempotent grants, spending, never negative", async (s) => {
    const u = await s.upsertUserByEmail("a@x.com");
    assert.deepEqual(await s.balance(u.id), { reading: 0, question: 0 });
    await s.credit({ userId: u.id, unit: "question", amount: 2, reason: "signup", ref: "r1" });
    const dup = await s.credit({ userId: u.id, unit: "question", amount: 2, reason: "signup", ref: "r1" });
    assert.equal(dup.duplicate, true);
    assert.equal((await s.balance(u.id)).question, 2);
    assert.equal((await s.spend({ userId: u.id, unit: "question", ref: "u1" })).ok, true);
    assert.equal((await s.spend({ userId: u.id, unit: "question", ref: "u1" })).duplicate, true);
    assert.equal((await s.spend({ userId: u.id, unit: "question", ref: "u2" })).ok, true);
    const empty = await s.spend({ userId: u.id, unit: "question", ref: "u3" });
    assert.deepEqual([empty.ok, empty.duplicate, empty.balance.question], [false, false, 0]);
    assert.equal(await s.hasRef("use", "u1"), true);
    assert.equal(await s.hasRef("use", "zzz"), false);
    assert.equal((await s.ledger(u.id)).length, 3);
    await assert.rejects(s.credit({ userId: u.id, unit: "question", amount: 0, reason: "x" }));
    await assert.rejects(s.credit({ userId: u.id, unit: "gold", amount: 1, reason: "x" }));
    await assert.rejects(s.credit({ userId: randomUUID(), unit: "question", amount: 1, reason: "x" }), /Unknown user/);
  });

  t("parallel spends of one credit succeed exactly once", async (s) => {
    const u = await s.upsertUserByEmail("a@x.com");
    await s.credit({ userId: u.id, unit: "reading", amount: 1, reason: "grant", ref: "g" });
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => s.spend({ userId: u.id, unit: "reading", ref: `p${i}` })));
    assert.equal(results.filter((r) => r.ok).length, 1);
    assert.equal((await s.balance(u.id)).reading, 0);
  });

  t("payments: settle once, wrong amount rejected, duplicate reference refused", async (s) => {
    const u = await s.upsertUserByEmail("a@x.com");
    const p = await s.createPayment({ userId: u.id, provider: "fake", providerRef: "o1", product: "questions_5", amountPaise: 4900, grants: [{ unit: "question", amount: 5 }] });
    assert.equal(p.status, "created");
    await assert.rejects(s.createPayment({ userId: u.id, provider: "fake", providerRef: "o1", product: "x", amountPaise: 1, grants: [] }), /already exists/);
    assert.equal((await s.settlePayment({ provider: "fake", providerRef: "o1", status: "paid", amountPaise: 100 })).error, "amount_mismatch");
    assert.equal((await s.settlePayment({ provider: "fake", providerRef: "nope", status: "paid", amountPaise: 1 })).error, "unknown_payment");
    const once = await Promise.all([1, 2, 3].map(() => s.settlePayment({ provider: "fake", providerRef: "o1", status: "paid", amountPaise: 4900, providerPaymentId: "pay1" })));
    assert.equal(once.filter((r) => r.ok && !r.duplicate).length, 1);
    assert.equal((await s.balance(u.id)).question, 5);
    const got = await s.getPaymentByProviderRef("fake", "o1");
    assert.deepEqual([got.status, got.providerPaymentId], ["paid", "pay1"]);
    assert.equal((await s.payments(u.id)).length, 1);
    assert.equal(await s.getPaymentByProviderRef("fake", "zzz"), null);
  });

  t("a failed payment can no longer fail a paid one", async (s) => {
    const u = await s.upsertUserByEmail("a@x.com");
    await s.createPayment({ userId: u.id, provider: "fake", providerRef: "o2", product: "reading", amountPaise: 9900, grants: [{ unit: "reading", amount: 1 }] });
    await s.settlePayment({ provider: "fake", providerRef: "o2", status: "paid", amountPaise: 9900 });
    const r = await s.settlePayment({ provider: "fake", providerRef: "o2", status: "failed" });
    assert.equal(r.payment.status, "paid");
  });

  t("sign-in tokens are single use and expire", async (s, { tick }) => {
    await s.createLoginToken({ tokenHash: "h1", email: "a@x.com", expiresAt: 1_000_000 + 60_000 });
    assert.equal(await s.consumeLoginToken("h1"), "a@x.com");
    assert.equal(await s.consumeLoginToken("h1"), null);
    await s.createLoginToken({ tokenHash: "h2", email: "b@x.com", expiresAt: 1_000_000 + 60_000 });
    tick(61_000);
    assert.equal(await s.consumeLoginToken("h2"), null);
    assert.equal(await s.consumeLoginToken("unknown"), null);
  });

  t("saved readings: per user, updated in place, deletable, capped", async (s) => {
    const a = await s.upsertUserByEmail("a@x.com");
    const b = await s.upsertUserByEmail("b@x.com");
    const r1 = await s.saveReading(a.id, { key: "k", title: "T", data: { n: 1 } });
    const r2 = await s.saveReading(a.id, { key: "k", title: "T2", data: { n: 2 } });
    assert.equal(r1.id, r2.id);
    assert.equal((await s.getReading(a.id, r1.id)).data.n, 2);
    assert.equal(await s.getReading(b.id, r1.id), null);
    assert.equal(await s.getReading(a.id, "not-an-id"), null);
    assert.equal(await s.deleteReading(b.id, r1.id), false);
    assert.equal(await s.deleteReading(a.id, r1.id), true);
    assert.equal((await s.listReadings(a.id)).length, 0);
    for (let i = 0; i < 55; i++) await s.saveReading(b.id, { key: `k${i}`, title: `t${i}`, data: {} });
    const list = await s.listReadings(b.id);
    assert.equal(list.length, 50);
    assert.ok(list.some((r) => r.title === "t54")); // the newest is kept
    await assert.rejects(s.saveReading(randomUUID(), { key: "k", title: "t", data: {} }), /Unknown user/);
  });

  t("usage limits: fixed window per key", async (s, { tick }) => {
    assert.equal((await s.hit("k", 2, 1000)).ok, true);
    const second = await s.hit("k", 2, 1000);
    assert.deepEqual([second.ok, second.remaining], [true, 0]);
    assert.equal((await s.hit("k", 2, 1000)).ok, false);
    assert.equal((await s.hit("other", 2, 1000)).ok, true);
    tick(1001);
    assert.equal((await s.hit("k", 2, 1000)).ok, true);
    // giving a use back
    await s.hit("u", 1, 1000);
    assert.equal((await s.hit("u", 1, 1000)).ok, false);
    await s.unhit("u");
    assert.equal((await s.hit("u", 1, 1000)).ok, true);
    await s.unhit("never-used"); // harmless
    assert.equal(await s.peek("never-used"), 0);
    assert.equal(await s.peek("u"), 1);
    tick(1001);
    assert.equal(await s.peek("u"), 0); // expired
    const burst = await Promise.all(Array.from({ length: 6 }, () => s.hit("burst", 3, 60_000)));
    assert.equal(burst.filter((r) => r.ok).length, 3);
  });
}

for (const [name, make] of stores) {
  test(`[${name}] admin overview counts accounts, readings and paid orders`, async () => {
    let clock = 10_000_000_000;
    const { store: s, done } = await make(() => clock);
    try {
      const old = await s.upsertUserByEmail("old@x.com");
      clock += 40 * 24 * 3600_000; // 40 days later
      const recent = await s.upsertUserByEmail("recent@x.com", { name: "Rec" });
      clock += 1000;
      await s.saveReading(recent.id, { key: "a", title: "A", data: {} });
      await s.saveReading(recent.id, { key: "b", title: "B", data: {} });
      await s.credit({ userId: recent.id, unit: "question", amount: 2, reason: "signup", ref: "x" });
      await s.createPayment({ userId: recent.id, provider: "fake", providerRef: "o1", product: "reading", amountPaise: 9900, grants: [{ unit: "reading", amount: 1 }] });
      await s.createPayment({ userId: old.id, provider: "fake", providerRef: "o2", product: "reading", amountPaise: 9900, grants: [] }); // never paid
      await s.settlePayment({ provider: "fake", providerRef: "o1", status: "paid", amountPaise: 9900 });
      const o = await s.adminOverview({ limit: 10 });
      assert.deepEqual(o.totals, { users: 2, readings: 2, usersWithReadings: 1, paidPayments: 1, revenuePaise: 9900 });
      assert.deepEqual(o.signups, { last24h: 1, last7d: 1, last30d: 1 });
      assert.deepEqual(o.products, [{ product: "reading", count: 1, amountPaise: 9900 }]);
      assert.equal(o.recentUsers[0].email, "recent@x.com");
      assert.equal(o.recentUsers[0].readings, 2);
      assert.equal(o.recentUsers[0].balance.question, 2);
      assert.equal(o.recentUsers[1].email, "old@x.com");
      assert.equal((await s.adminOverview({ limit: 1 })).recentUsers.length, 1);
    } finally {
      await done?.();
    }
  });
}
