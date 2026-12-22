// Accounts, credits ledger, payments and rate-limit counters.
//
// This file-backed store is for local development and a single small server. Every method is async and
// the methods are domain operations (not generic reads/writes), so a Postgres version can replace it later
// by implementing the same methods; test/store.test.js is the contract it must pass.
//
// Safety rules for money data:
//  - each operation reads the file fresh, changes it, and writes it atomically (temp file + rename);
//  - a damaged file is never replaced silently: opening it throws, so a ledger is not lost by accident;
//  - credits are only added or removed through ledger entries, and balances are derived from them.
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { createPgStore } from "./pg-store.js";

const emptyDoc = () => ({ version: 1, users: {}, phoneIndex: {}, emailIndex: {}, balances: {}, ledger: [], refs: {}, payments: {}, providerIndex: {}, counters: {}, loginTokens: {}, readings: {}, readingIndex: {} });
const MAX_READINGS_PER_USER = 50;
const UNITS = ["reading", "question"];

export function createStore({ path = process.env.APP_DB_FILE || "data/app.json", now = Date.now } = {}) {
  const memory = path === ":memory:";
  let mem = emptyDoc();

  if (!memory) mkdirSync(dirname(path), { recursive: true });

  const load = () => {
    if (memory) return structuredClone(mem); // a copy, so a change that fails half-way leaves nothing behind
    if (!existsSync(path)) return emptyDoc();
    try {
      const doc = JSON.parse(readFileSync(path, "utf8"));
      if (doc?.version !== 1) throw new Error("unknown version");
      return { ...emptyDoc(), ...doc }; // files written before a collection existed get it empty
    } catch (err) {
      throw new Error(`The database file ${path} is damaged (${err.message}). Restore it from a backup; it was not changed.`);
    }
  };
  const save = (doc) => {
    if (memory) return void (mem = doc);
    const tmp = `${path}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(doc));
    renameSync(tmp, path); // atomic: a reader never sees half a file
  };
  /** Run a change on a fresh copy of the data and write it back only if the change finishes. */
  const transact = async (fn) => {
    const doc = load();
    const result = fn(doc);
    save(doc);
    return result;
  };
  const read = async (fn) => fn(load());

  const bal = (doc, userId) => (doc.balances[userId] ??= { reading: 0, question: 0 });
  const copy = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

  /** Add a ledger entry and update the balance. `ref` makes it idempotent per (reason, ref). */
  function addEntry(doc, { userId, unit, delta, reason, ref }) {
    if (!UNITS.includes(unit)) throw new Error(`Unknown unit "${unit}"`);
    if (!doc.users[userId]) throw new Error("Unknown user");
    const refKey = ref ? `${reason}:${ref}` : null;
    if (refKey && doc.refs[refKey]) return { duplicate: true, entry: doc.ledger.find((e) => e.id === doc.refs[refKey]) };
    const entry = { id: randomUUID(), userId, unit, delta, reason, ref: ref ?? null, createdAt: now() };
    doc.ledger.push(entry);
    if (refKey) doc.refs[refKey] = entry.id;
    bal(doc, userId)[unit] += delta;
    return { duplicate: false, entry };
  }

  return {
    // ---- users ----
    /** Find the account for an E.164 phone number, creating it on first contact. */
    upsertUserByPhone: (phone) =>
      transact((doc) => {
        let id = doc.phoneIndex[phone];
        if (!id) {
          id = randomUUID();
          doc.users[id] = { id, phone, email: null, name: null, gender: null, createdAt: now() };
          doc.phoneIndex[phone] = id;
        }
        return copy(doc.users[id]);
      }),
    /** Find the account for an email address (already verified by Google or an email link), creating it on first sign-in. */
    upsertUserByEmail: (email, { name = null } = {}) =>
      transact((doc) => {
        let id = doc.emailIndex[email];
        if (!id) {
          id = randomUUID();
          doc.users[id] = { id, phone: null, email, name, gender: null, createdAt: now() };
          doc.emailIndex[email] = id;
        } else if (name && !doc.users[id].name) doc.users[id].name = name;
        return copy(doc.users[id]);
      }),
    getUser: (id) => read((doc) => copy(doc.users[id] ?? null)),
    /** Profile fields only: name, gender, birth (saved birth details for chat). */
    updateUser: (id, patch) =>
      transact((doc) => {
        if (!doc.users[id]) throw new Error("Unknown user");
        for (const k of ["name", "gender", "birth"]) if (k in patch) doc.users[id][k] = patch[k];
        return copy(doc.users[id]);
      }),

    // ---- credits ledger ----
    balance: (userId) => read((doc) => copy(doc.balances[userId] ?? { reading: 0, question: 0 })),
    ledger: (userId) => read((doc) => copy(doc.ledger.filter((e) => e.userId === userId))),
    /** Add credits (purchase, grant, refund). Idempotent per (reason, ref). */
    credit: ({ userId, unit, amount, reason, ref }) =>
      transact((doc) => {
        if (!(amount > 0) || !Number.isInteger(amount)) throw new Error("Amount must be a positive whole number");
        const r = addEntry(doc, { userId, unit, delta: amount, reason, ref });
        return { duplicate: r.duplicate, balance: copy(bal(doc, userId)) };
      }),
    /**
     * Use credits. Fails (without changing anything) when the balance is too low, so a balance never goes
     * negative. Idempotent per ref: the same ref is never charged twice.
     */
    spend: ({ userId, unit, amount = 1, reason = "use", ref }) =>
      transact((doc) => {
        if (!(amount > 0) || !Number.isInteger(amount)) throw new Error("Amount must be a positive whole number");
        if (!doc.users[userId]) throw new Error("Unknown user");
        if (ref && doc.refs[`${reason}:${ref}`]) return { ok: false, duplicate: true, balance: copy(bal(doc, userId)) };
        if (bal(doc, userId)[unit] < amount) return { ok: false, duplicate: false, balance: copy(bal(doc, userId)) };
        addEntry(doc, { userId, unit, delta: -amount, reason, ref });
        return { ok: true, duplicate: false, balance: copy(bal(doc, userId)) };
      }),

    /** True if a ledger entry with this reason and ref exists (used to remember "this reading was paid for"). */
    hasRef: (reason, ref) => read((doc) => Boolean(doc.refs[`${reason}:${ref}`])),

    // ---- payments ----
    /** Record an order before the user pays. `grants` is a snapshot of what the payment buys. */
    createPayment: ({ userId, provider, providerRef, product, amountPaise, currency = "INR", grants }) =>
      transact((doc) => {
        if (!doc.users[userId]) throw new Error("Unknown user");
        const key = `${provider}:${providerRef}`;
        if (doc.providerIndex[key]) throw new Error("A payment with that provider reference already exists");
        const payment = { id: randomUUID(), userId, provider, providerRef, product, amountPaise, currency, grants, status: "created", providerPaymentId: null, createdAt: now(), paidAt: null };
        doc.payments[payment.id] = payment;
        doc.providerIndex[key] = payment.id;
        return copy(payment);
      }),
    getPaymentByProviderRef: (provider, providerRef) => read((doc) => copy(doc.payments[doc.providerIndex[`${provider}:${providerRef}`]] ?? null)),
    /**
     * Apply a provider's "paid" or "failed" event. Safe to call many times for the same event (webhooks retry):
     * credits are granted exactly once, and the amount must match what was ordered.
     */
    settlePayment: ({ provider, providerRef, status, amountPaise, providerPaymentId }) =>
      transact((doc) => {
        const payment = doc.payments[doc.providerIndex[`${provider}:${providerRef}`]];
        if (!payment) return { ok: false, error: "unknown_payment" };
        if (status === "paid") {
          if (amountPaise !== payment.amountPaise) return { ok: false, error: "amount_mismatch", payment: copy(payment) };
          if (payment.status === "paid") return { ok: true, duplicate: true, payment: copy(payment) };
          payment.status = "paid";
          payment.paidAt = now();
          payment.providerPaymentId = providerPaymentId ?? null;
          for (const g of payment.grants) addEntry(doc, { userId: payment.userId, unit: g.unit, delta: g.amount, reason: "purchase", ref: `${payment.id}:${g.unit}` });
          return { ok: true, duplicate: false, payment: copy(payment), balance: copy(bal(doc, payment.userId)) };
        }
        if (status === "failed" && payment.status === "created") payment.status = "failed";
        return { ok: true, duplicate: false, payment: copy(payment) };
      }),
    payments: (userId) => read((doc) => copy(Object.values(doc.payments).filter((p) => p.userId === userId))),

    // ---- sign-in links ----
    /** Store the hash of a one-time sign-in token (never the token itself). */
    createLoginToken: ({ tokenHash, email, expiresAt }) =>
      transact((doc) => {
        for (const [k, v] of Object.entries(doc.loginTokens)) if (v.expiresAt <= now()) delete doc.loginTokens[k]; // sweep
        doc.loginTokens[tokenHash] = { email, expiresAt };
      }),
    /** Use a sign-in token once: returns the email it was issued for, or null if unknown, used or expired. */
    consumeLoginToken: (tokenHash) =>
      transact((doc) => {
        const t = doc.loginTokens[tokenHash];
        if (!t) return null;
        delete doc.loginTokens[tokenHash]; // single use, even if it turns out to be expired
        return t.expiresAt > now() ? t.email : null;
      }),

    // ---- saved readings (per account) ----
    /** Create or update this account's reading for `key` (one per chart). `data` is opaque to the store. */
    saveReading: (userId, { key, title, data }) =>
      transact((doc) => {
        if (!doc.users[userId]) throw new Error("Unknown user");
        const idxKey = `${userId}:${key}`;
        let r = doc.readings[doc.readingIndex[idxKey]];
        if (r) Object.assign(r, { title, data, updatedAt: now() });
        else {
          r = { id: randomUUID(), userId, key, title, data, createdAt: now(), updatedAt: now() };
          doc.readings[r.id] = r;
          doc.readingIndex[idxKey] = r.id;
        }
        // newest first; on equal times the one just saved, then the most recently created, is kept
        const mine = Object.values(doc.readings).filter((x) => x.userId === userId).reverse().sort((a, b) => b.updatedAt - a.updatedAt || (b.id === r.id) - (a.id === r.id));
        for (const old of mine.slice(MAX_READINGS_PER_USER)) {
          delete doc.readings[old.id];
          delete doc.readingIndex[`${userId}:${old.key}`];
        }
        return { id: r.id, title: r.title, updatedAt: r.updatedAt };
      }),
    listReadings: (userId) =>
      read((doc) =>
        Object.values(doc.readings)
          .filter((r) => r.userId === userId)
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .map((r) => ({ id: r.id, title: r.title, createdAt: r.createdAt, updatedAt: r.updatedAt })),
      ),
    getReading: (userId, id) => read((doc) => (doc.readings[id]?.userId === userId ? copy(doc.readings[id]) : null)),
    deleteReading: (userId, id) =>
      transact((doc) => {
        const r = doc.readings[id];
        if (!r || r.userId !== userId) return false;
        delete doc.readings[id];
        delete doc.readingIndex[`${userId}:${r.key}`];
        return true;
      }),

    /** How many uses a fixed-window counter has now (0 if unused or expired), without counting one. */
    peek: (key) => read((doc) => (doc.counters[key] && doc.counters[key].resetAt > now() ? doc.counters[key].count : 0)),
    /** Live counters whose key starts with `prefix`, as { key: count }. Used by the funnel page. */
    counters: (prefix) => read((doc) => Object.fromEntries(Object.entries(doc.counters).filter(([k, c]) => k.startsWith(prefix) && c.resetAt > now()).map(([k, c]) => [k, c.count]))),
    /** What happened since `since` (ms): new accounts, people who ran a reading, checkouts started, and paid ones. */
    funnelCounts: (since) =>
      read((doc) => {
        const payments = Object.values(doc.payments).filter((p) => p.createdAt >= since);
        const byProvider = {};
        for (const p of payments) {
          byProvider[p.provider] ??= { started: 0, paid: 0 };
          byProvider[p.provider].started += 1;
          if (p.status === "paid") byProvider[p.provider].paid += 1;
        }
        return {
          signups: Object.values(doc.users).filter((u) => u.createdAt >= since).length,
          readers: new Set(Object.values(doc.readings).filter((r) => r.createdAt >= since).map((r) => r.userId)).size,
          started: payments.length,
          paid: payments.filter((p) => p.status === "paid").length,
          byProvider,
        };
      }),
    /** Give back one use of a fixed-window counter (when the work it counted did not happen). */
    unhit: (key) =>
      transact((doc) => {
        const c = doc.counters[key];
        if (c && c.resetAt > now() && c.count > 0) c.count -= 1;
      }),
    /** Numbers for the admin page: totals, recent sign-ups and the newest accounts. */
    adminOverview: ({ limit = 50 } = {}) =>
      read((doc) => {
        const t = now();
        const users = Object.values(doc.users);
        const since = (ms) => users.filter((u) => u.createdAt >= t - ms).length;
        const readings = Object.values(doc.readings);
        const paid = Object.values(doc.payments).filter((p) => p.status === "paid");
        const byProduct = {};
        for (const p of paid) {
          const key = `${p.product}:${p.currency ?? "INR"}`;
          byProduct[key] ??= { product: p.product, currency: p.currency ?? "INR", count: 0, amountPaise: 0 };
          byProduct[key].count += 1;
          byProduct[key].amountPaise += p.amountPaise;
        }
        return {
          totals: { users: users.length, readings: readings.length, usersWithReadings: new Set(readings.map((r) => r.userId)).size, paidPayments: paid.length, revenuePaise: paid.filter((p) => (p.currency ?? "INR") === "INR").reduce((n, p) => n + p.amountPaise, 0), revenueUsdCents: paid.filter((p) => p.currency === "USD").reduce((n, p) => n + p.amountPaise, 0) },
          signups: { last24h: since(24 * 3600_000), last7d: since(7 * 24 * 3600_000), last30d: since(30 * 24 * 3600_000) },
          products: Object.values(byProduct),
          recentUsers: users
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(0, limit)
            .map((u) => ({ id: u.id, email: u.email ?? null, name: u.name ?? null, createdAt: u.createdAt, readings: readings.filter((r) => r.userId === u.id).length, balance: copy(doc.balances[u.id] ?? { reading: 0, question: 0 }) })),
        };
      }),
    ping: async () => void load(),

    // ---- usage limits ----
    /** Fixed-window counter: allow at most `limit` hits per `windowMs` for this key. */
    hit: (key, limit, windowMs) =>
      transact((doc) => {
        const t = now();
        for (const [k, c] of Object.entries(doc.counters)) if (c.resetAt <= t) delete doc.counters[k]; // sweep
        const c = (doc.counters[key] ??= { count: 0, resetAt: t + windowMs });
        if (c.count >= limit) return { ok: false, count: c.count, remaining: 0, resetAt: c.resetAt };
        c.count += 1;
        return { ok: true, count: c.count, remaining: limit - c.count, resetAt: c.resetAt };
      }),
  };
}

let shared;
/** The store used by the app: Postgres when DATABASE_URL is set (production), otherwise the local file. */
export const getStore = () => (shared ??= process.env.DATABASE_URL ? createPgStore() : createStore());
