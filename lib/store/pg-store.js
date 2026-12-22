// Postgres version of the store. Same methods as file-store.js (test/store-contract.test.js checks both).
//
// Money safety:
//  - every change runs in one transaction; the account row is locked first, so two requests for the same
//    account (two tabs, a double click, a webhook arriving mid-purchase) are handled one after the other;
//  - credits only change through ledger rows, and the ledger has a unique (reason, ref) so a retried event
//    can never be applied twice;
//  - balances can never go below zero (CHECK constraint as a last line of defence).
import { randomUUID } from "node:crypto";
import pg from "pg";

const MAX_READINGS_PER_USER = 50;
const UNITS = ["reading", "question"];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email text UNIQUE,
  name text,
  gender text,
  birth jsonb,
  created_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS balances (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  reading integer NOT NULL DEFAULT 0 CHECK (reading >= 0),
  question integer NOT NULL DEFAULT 0 CHECK (question >= 0)
);
CREATE TABLE IF NOT EXISTS ledger (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  unit text NOT NULL,
  delta integer NOT NULL,
  reason text NOT NULL,
  ref text,
  created_at bigint NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ledger_reason_ref ON ledger (reason, ref) WHERE ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS ledger_user ON ledger (user_id);
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  provider text NOT NULL,
  provider_ref text NOT NULL,
  product text NOT NULL,
  amount_paise integer NOT NULL,
  currency text NOT NULL,
  grants jsonb NOT NULL,
  status text NOT NULL,
  provider_payment_id text,
  created_at bigint NOT NULL,
  paid_at bigint,
  UNIQUE (provider, provider_ref)
);
CREATE INDEX IF NOT EXISTS payments_user ON payments (user_id);
CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash text PRIMARY KEY,
  email text NOT NULL,
  expires_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS readings (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  key text NOT NULL,
  title text NOT NULL,
  data jsonb NOT NULL,
  created_at bigint NOT NULL,
  updated_at bigint NOT NULL,
  UNIQUE (user_id, key)
);
CREATE TABLE IF NOT EXISTS counters (
  key text PRIMARY KEY,
  count integer NOT NULL,
  reset_at bigint NOT NULL
);
`;

const userRow = (r) => (r ? { id: r.id, email: r.email, name: r.name, gender: r.gender, ...(r.birth ? { birth: r.birth } : {}), createdAt: r.created_at } : null);
const paymentRow = (r) =>
  r && {
    id: r.id, userId: r.user_id, provider: r.provider, providerRef: r.provider_ref, product: r.product,
    amountPaise: r.amount_paise, currency: r.currency, grants: r.grants, status: r.status,
    providerPaymentId: r.provider_payment_id, createdAt: r.created_at, paidAt: r.paid_at,
  };

export function createPgStore({ connectionString = process.env.DATABASE_URL, now = Date.now, pool: given } = {}) {
  if (!connectionString && !given) throw new Error("DATABASE_URL is not set.");
  const pool =
    given ??
    new pg.Pool({
      connectionString,
      max: Number(process.env.PG_POOL_MAX || 10),
      // bigint columns hold millisecond times; they fit safely in a JS number
      types: { getTypeParser: (oid, format) => (oid === 20 ? Number : pg.types.getTypeParser(oid, format)) },
    });

  // Create the tables on first use. The advisory lock stops two starting servers from racing.
  let ready;
  const init = () =>
    (ready ??= (async () => {
      const c = await pool.connect();
      try {
        await c.query("SELECT pg_advisory_lock(727274)");
        await c.query(SCHEMA);
        await c.query("SELECT pg_advisory_unlock(727274)");
      } finally {
        c.release();
      }
    })().catch((e) => {
      ready = undefined; // try again on the next call instead of staying broken
      throw e;
    }));

  async function tx(fn) {
    await init();
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const r = await fn(c);
      await c.query("COMMIT");
      return r;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }
  const q = async (text, params) => (await init(), pool.query(text, params));

  const lockUser = async (c, userId) => {
    const { rows } = await c.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [userId]);
    if (!rows.length) throw new Error("Unknown user");
  };
  const balanceOf = async (c, userId) => {
    const { rows } = await c.query("SELECT reading, question FROM balances WHERE user_id = $1", [userId]);
    return rows[0] ?? { reading: 0, question: 0 };
  };
  const positive = (amount) => {
    if (!(amount > 0) || !Number.isInteger(amount)) throw new Error("Amount must be a positive whole number");
  };

  /** Add a ledger row and move the balance. Caller holds the user lock. Idempotent per (reason, ref). */
  async function addEntry(c, { userId, unit, delta, reason, ref }) {
    if (!UNITS.includes(unit)) throw new Error(`Unknown unit "${unit}"`);
    const ins = await c.query(
      "INSERT INTO ledger (id, user_id, unit, delta, reason, ref, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id",
      [randomUUID(), userId, unit, delta, reason, ref ?? null, now()],
    );
    if (!ins.rowCount) return { duplicate: true };
    await c.query("INSERT INTO balances (user_id) VALUES ($1) ON CONFLICT DO NOTHING", [userId]);
    await c.query(`UPDATE balances SET ${unit} = ${unit} + $2 WHERE user_id = $1`, [userId, delta]);
    return { duplicate: false };
  }

  return {
    // ---- users ----
    upsertUserByEmail: (email, { name = null } = {}) =>
      tx(async (c) => {
        const { rows } = await c.query(
          `INSERT INTO users (id, email, name, created_at) VALUES ($1,$2,$3,$4)
           ON CONFLICT (email) DO UPDATE SET name = COALESCE(users.name, EXCLUDED.name) RETURNING *`,
          [randomUUID(), email, name, now()],
        );
        return userRow(rows[0]);
      }),
    getUser: async (id) => {
      if (!/^[0-9a-f-]{36}$/i.test(String(id))) return null;
      return userRow((await q("SELECT * FROM users WHERE id = $1", [id])).rows[0]);
    },
    updateUser: (id, patch) =>
      tx(async (c) => {
        await lockUser(c, id);
        for (const k of ["name", "gender", "birth"]) {
          if (k in patch) await c.query(`UPDATE users SET ${k} = $2 WHERE id = $1`, [id, k === "birth" ? JSON.stringify(patch[k]) : patch[k]]);
        }
        return userRow((await c.query("SELECT * FROM users WHERE id = $1", [id])).rows[0]);
      }),

    // ---- credits ledger ----
    balance: async (userId) => {
      const { rows } = await q("SELECT reading, question FROM balances WHERE user_id = $1", [userId]);
      return rows[0] ?? { reading: 0, question: 0 };
    },
    ledger: async (userId) =>
      (await q("SELECT * FROM ledger WHERE user_id = $1 ORDER BY created_at, id", [userId])).rows.map((r) => ({
        id: r.id, userId: r.user_id, unit: r.unit, delta: r.delta, reason: r.reason, ref: r.ref, createdAt: r.created_at,
      })),
    credit: ({ userId, unit, amount, reason, ref }) =>
      tx(async (c) => {
        positive(amount);
        await lockUser(c, userId);
        const r = await addEntry(c, { userId, unit, delta: amount, reason, ref });
        return { duplicate: r.duplicate, balance: await balanceOf(c, userId) };
      }),
    spend: ({ userId, unit, amount = 1, reason = "use", ref }) =>
      tx(async (c) => {
        positive(amount);
        if (!UNITS.includes(unit)) throw new Error(`Unknown unit "${unit}"`);
        await lockUser(c, userId);
        if (ref && (await c.query("SELECT 1 FROM ledger WHERE reason = $1 AND ref = $2", [reason, ref])).rowCount) {
          return { ok: false, duplicate: true, balance: await balanceOf(c, userId) };
        }
        const balance = await balanceOf(c, userId);
        if (balance[unit] < amount) return { ok: false, duplicate: false, balance };
        await addEntry(c, { userId, unit, delta: -amount, reason, ref });
        return { ok: true, duplicate: false, balance: await balanceOf(c, userId) };
      }),
    hasRef: async (reason, ref) => (await q("SELECT 1 FROM ledger WHERE reason = $1 AND ref = $2", [reason, ref])).rowCount > 0,

    // ---- payments ----
    createPayment: ({ userId, provider, providerRef, product, amountPaise, currency = "INR", grants }) =>
      tx(async (c) => {
        await lockUser(c, userId);
        const { rows } = await c.query(
          `INSERT INTO payments (id, user_id, provider, provider_ref, product, amount_paise, currency, grants, status, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'created',$9) ON CONFLICT (provider, provider_ref) DO NOTHING RETURNING *`,
          [randomUUID(), userId, provider, providerRef, product, amountPaise, currency, JSON.stringify(grants), now()],
        );
        if (!rows.length) throw new Error("A payment with that provider reference already exists");
        return paymentRow(rows[0]);
      }),
    getPaymentByProviderRef: async (provider, providerRef) =>
      paymentRow((await q("SELECT * FROM payments WHERE provider = $1 AND provider_ref = $2", [provider, providerRef])).rows[0]) ?? null,
    settlePayment: ({ provider, providerRef, status, amountPaise, providerPaymentId }) =>
      tx(async (c) => {
        const found = await c.query("SELECT * FROM payments WHERE provider = $1 AND provider_ref = $2 FOR UPDATE", [provider, providerRef]);
        if (!found.rows.length) return { ok: false, error: "unknown_payment" };
        let payment = paymentRow(found.rows[0]);
        if (status === "paid") {
          if (amountPaise !== payment.amountPaise) return { ok: false, error: "amount_mismatch", payment };
          if (payment.status === "paid") return { ok: true, duplicate: true, payment };
          await lockUser(c, payment.userId);
          await c.query("UPDATE payments SET status = 'paid', paid_at = $2, provider_payment_id = $3 WHERE id = $1", [payment.id, now(), providerPaymentId ?? null]);
          for (const g of payment.grants) await addEntry(c, { userId: payment.userId, unit: g.unit, delta: g.amount, reason: "purchase", ref: `${payment.id}:${g.unit}` });
          payment = paymentRow((await c.query("SELECT * FROM payments WHERE id = $1", [payment.id])).rows[0]);
          return { ok: true, duplicate: false, payment, balance: await balanceOf(c, payment.userId) };
        }
        if (status === "failed" && payment.status === "created") {
          await c.query("UPDATE payments SET status = 'failed' WHERE id = $1", [payment.id]);
          payment = { ...payment, status: "failed" };
        }
        return { ok: true, duplicate: false, payment };
      }),
    payments: async (userId) => (await q("SELECT * FROM payments WHERE user_id = $1 ORDER BY created_at", [userId])).rows.map(paymentRow),

    // ---- sign-in links ----
    createLoginToken: ({ tokenHash, email, expiresAt }) =>
      tx(async (c) => {
        await c.query("DELETE FROM login_tokens WHERE expires_at <= $1", [now()]);
        await c.query("INSERT INTO login_tokens (token_hash, email, expires_at) VALUES ($1,$2,$3) ON CONFLICT (token_hash) DO UPDATE SET email = EXCLUDED.email, expires_at = EXCLUDED.expires_at", [tokenHash, email, expiresAt]);
      }),
    consumeLoginToken: async (tokenHash) => {
      const { rows } = await q("DELETE FROM login_tokens WHERE token_hash = $1 RETURNING email, expires_at", [tokenHash]); // single use, even if expired
      return rows[0] && rows[0].expires_at > now() ? rows[0].email : null;
    },

    // ---- saved readings ----
    saveReading: (userId, { key, title, data }) =>
      tx(async (c) => {
        await lockUser(c, userId);
        const t = now();
        const { rows } = await c.query(
          `INSERT INTO readings (id, user_id, key, title, data, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$6)
           ON CONFLICT (user_id, key) DO UPDATE SET title = EXCLUDED.title, data = EXCLUDED.data, updated_at = EXCLUDED.updated_at
           RETURNING id, title, updated_at`,
          [randomUUID(), userId, key, title, JSON.stringify(data), t],
        );
        await c.query(
          `DELETE FROM readings WHERE user_id = $1 AND id NOT IN
             (SELECT id FROM readings WHERE user_id = $1 ORDER BY updated_at DESC, (id = $2) DESC LIMIT ${MAX_READINGS_PER_USER})`,
          [userId, rows[0].id],
        );
        return { id: rows[0].id, title: rows[0].title, updatedAt: rows[0].updated_at };
      }),
    listReadings: async (userId) =>
      (await q("SELECT id, title, created_at, updated_at FROM readings WHERE user_id = $1 ORDER BY updated_at DESC", [userId])).rows.map((r) => ({
        id: r.id, title: r.title, createdAt: r.created_at, updatedAt: r.updated_at,
      })),
    getReading: async (userId, id) => {
      if (!/^[0-9a-f-]{36}$/i.test(String(id))) return null;
      const r = (await q("SELECT * FROM readings WHERE id = $1 AND user_id = $2", [id, userId])).rows[0];
      return r ? { id: r.id, userId: r.user_id, key: r.key, title: r.title, data: r.data, createdAt: r.created_at, updatedAt: r.updated_at } : null;
    },
    deleteReading: async (userId, id) => {
      if (!/^[0-9a-f-]{36}$/i.test(String(id))) return false;
      return (await q("DELETE FROM readings WHERE id = $1 AND user_id = $2", [id, userId])).rowCount > 0;
    },

    // ---- usage limits ----
    hit: (key, limit, windowMs) =>
      tx(async (c) => {
        const t = now();
        if (Math.random() < 0.02) await c.query("DELETE FROM counters WHERE reset_at <= $1", [t]);
        const { rows } = await c.query(
          `INSERT INTO counters (key, count, reset_at) VALUES ($1, 0, $2)
           ON CONFLICT (key) DO UPDATE SET
             count = CASE WHEN counters.reset_at <= $3 THEN 0 ELSE counters.count END,
             reset_at = CASE WHEN counters.reset_at <= $3 THEN $2 ELSE counters.reset_at END
           RETURNING count, reset_at`,
          [key, t + windowMs, t],
        );
        const { count, reset_at: resetAt } = rows[0];
        if (count >= limit) return { ok: false, count, remaining: 0, resetAt };
        await c.query("UPDATE counters SET count = count + 1 WHERE key = $1", [key]);
        return { ok: true, count: count + 1, remaining: limit - count - 1, resetAt };
      }),

    peek: async (key) => (await q("SELECT count FROM counters WHERE key = $1 AND reset_at > $2", [key, now()])).rows[0]?.count ?? 0,
    /** Live counters whose key starts with `prefix`, as { key: count }. Used by the funnel page. */
    counters: async (prefix) => {
      const rows = (await q("SELECT key, count FROM counters WHERE key LIKE $1 AND reset_at > $2", [`${String(prefix).replace(/[%_\\]/g, "\\$&")}%`, now()])).rows;
      return Object.fromEntries(rows.map((r) => [r.key, r.count]));
    },
    /** What happened since `since` (ms): new accounts, people who ran a reading, checkouts started, and paid ones. */
    funnelCounts: async (since) => {
      const r = (
        await q(
          `SELECT (SELECT count(*) FROM users WHERE created_at >= $1)::int AS signups,
                  (SELECT count(DISTINCT user_id) FROM readings WHERE created_at >= $1)::int AS readers,
                  (SELECT count(*) FROM payments WHERE created_at >= $1)::int AS started,
                  (SELECT count(*) FROM payments WHERE created_at >= $1 AND status = 'paid')::int AS paid`,
          [since],
        )
      ).rows[0];
      const byProvider = (await q("SELECT provider, count(*)::int AS started, count(*) FILTER (WHERE status = 'paid')::int AS paid FROM payments WHERE created_at >= $1 GROUP BY provider", [since])).rows;
      return { signups: r.signups, readers: r.readers, started: r.started, paid: r.paid, byProvider: Object.fromEntries(byProvider.map((p) => [p.provider, { started: p.started, paid: p.paid }])) };
    },
    unhit: async (key) => void (await q("UPDATE counters SET count = count - 1 WHERE key = $1 AND reset_at > $2 AND count > 0", [key, now()])),
    adminOverview: async ({ limit = 50 } = {}) => {
      const t = now();
      const one = async (text, params) => (await q(text, params)).rows[0];
      const totals = await one(
        `SELECT (SELECT count(*) FROM users)::int AS users,
                (SELECT count(*) FROM readings)::int AS readings,
                (SELECT count(DISTINCT user_id) FROM readings)::int AS users_with_readings,
                (SELECT count(*) FROM payments WHERE status = 'paid')::int AS paid_payments,
                (SELECT coalesce(sum(amount_paise), 0) FROM payments WHERE status = 'paid' AND currency = 'INR')::bigint AS revenue,
                (SELECT coalesce(sum(amount_paise), 0) FROM payments WHERE status = 'paid' AND currency = 'USD')::bigint AS revenue_usd`,
      );
      const signups = await one(
        `SELECT count(*) FILTER (WHERE created_at >= $1)::int AS d1, count(*) FILTER (WHERE created_at >= $2)::int AS d7, count(*) FILTER (WHERE created_at >= $3)::int AS d30 FROM users`,
        [t - 24 * 3600_000, t - 7 * 24 * 3600_000, t - 30 * 24 * 3600_000],
      );
      const products = (await q("SELECT product, currency, count(*)::int AS count, sum(amount_paise)::bigint AS amount FROM payments WHERE status = 'paid' GROUP BY product, currency ORDER BY product, currency")).rows;
      const users = (
        await q(
          `SELECT u.id, u.email, u.name, u.created_at, (SELECT count(*) FROM readings r WHERE r.user_id = u.id)::int AS readings,
                  coalesce(b.reading, 0) AS bal_reading, coalesce(b.question, 0) AS bal_question
           FROM users u LEFT JOIN balances b ON b.user_id = u.id ORDER BY u.created_at DESC LIMIT $1`,
          [limit],
        )
      ).rows;
      return {
        totals: { users: totals.users, readings: totals.readings, usersWithReadings: totals.users_with_readings, paidPayments: totals.paid_payments, revenuePaise: Number(totals.revenue), revenueUsdCents: Number(totals.revenue_usd) },
        signups: { last24h: signups.d1, last7d: signups.d7, last30d: signups.d30 },
        products: products.map((p) => ({ product: p.product, currency: p.currency, count: p.count, amountPaise: Number(p.amount) })),
        recentUsers: users.map((u) => ({ id: u.id, email: u.email, name: u.name, createdAt: u.created_at, readings: u.readings, balance: { reading: u.bal_reading, question: u.bal_question } })),
      };
    },
    ping: async () => void (await q("SELECT 1")),
    close: () => pool.end(),
  };
}
