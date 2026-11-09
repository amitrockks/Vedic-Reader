import test from "node:test";
import assert from "node:assert/strict";
import { SignJWT, exportJWK, generateKeyPair, createLocalJWKSet } from "jose";
import { signSession, readSession, signOAuthState, readOAuthState } from "../lib/auth/session.js";
import { normalizeEmail, sendLoginEmail, hashToken } from "../lib/auth/email.js";
import { requestEmailLogin, verifyEmailLogin } from "../lib/auth/service.js";
import { authUrl, exchangeCode, newAttempt, verifyIdToken } from "../lib/auth/google.js";
import { sameOrigin } from "../lib/auth/csrf.js";
import { createStore } from "../lib/store/file-store.js";

const SECRET = "x".repeat(40);
const env = { AUTH_SECRET: SECRET, NODE_ENV: "test" };
const mem = (now) => createStore({ path: ":memory:", now });

test("session round trip, tamper, expiry, wrong secret", async () => {
  const t = await signSession("u1", { env });
  assert.equal(await readSession(t, { env }), "u1");
  assert.equal(await readSession(t + "x", { env }), null);
  assert.equal(await readSession(t, { env: { ...env, AUTH_SECRET: "y".repeat(40) } }), null);
  assert.equal(await readSession(t, { env, now: new Date(Date.now() + 31 * 86400_000) }), null);
  assert.equal(await readSession("", { env }), null);
});

test("production requires a real AUTH_SECRET", async () => {
  await assert.rejects(signSession("u", { env: { NODE_ENV: "production", AUTH_SECRET: "short" } }), /AUTH_SECRET/);
});

test("oauth state round trip", async () => {
  const t = await signOAuthState({ state: "s", nonce: "n", verifier: "v" }, { env });
  const p = await readOAuthState(t, { env });
  assert.equal(p.state, "s");
  assert.equal(await readOAuthState("junk", { env }), null);
});

test("normalizeEmail", () => {
  assert.equal(normalizeEmail("  Foo@Bar.COM "), "foo@bar.com");
  for (const bad of ["", "a", "a@b", "a b@c.com", null, "x".repeat(260) + "@a.com"]) assert.equal(normalizeEmail(bad), null);
});

test("email link: single use, expiry, no enumeration, creates one account", async () => {
  let t = 1_000_000;
  const store = mem(() => t);
  let link;
  const send = async ({ link: l }) => ((link = l), { sent: true });
  const r = await requestEmailLogin({ store, email: "A@x.com", appUrl: "http://h", send, now: () => t });
  assert.deepEqual(r, { ok: true });
  const token = new URL(link).searchParams.get("token");
  const u = await verifyEmailLogin({ store, token });
  assert.equal(u.email, "a@x.com");
  assert.equal(await verifyEmailLogin({ store, token }), null); // used
  await requestEmailLogin({ store, email: "a@x.com", appUrl: "http://h", send, now: () => t });
  const token2 = new URL(link).searchParams.get("token");
  t += 16 * 60_000;
  assert.equal(await verifyEmailLogin({ store, token: token2 }), null); // expired
  await requestEmailLogin({ store, email: "a@x.com", appUrl: "http://h", send, now: () => t });
  const again = await verifyEmailLogin({ store, token: new URL(link).searchParams.get("token") });
  assert.equal(again.id, u.id);
  assert.equal(await verifyEmailLogin({ store, token: "short" }), null);
});

test("email link: invalid address and rate limit", async () => {
  const store = mem();
  const send = async () => ({ sent: true });
  assert.equal((await requestEmailLogin({ store, email: "nope", appUrl: "http://h", send })).error, "invalid_email");
  for (let i = 0; i < 5; i++) assert.equal((await requestEmailLogin({ store, email: "r@x.com", appUrl: "http://h", send })).ok, true);
  assert.equal((await requestEmailLogin({ store, email: "r@x.com", appUrl: "http://h", send })).error, "rate_limited");
});

test("only the token hash is stored", async () => {
  const store = mem();
  let link;
  await requestEmailLogin({ store, email: "h@x.com", appUrl: "http://h", send: async ({ link: l }) => ((link = l), {}) });
  const token = new URL(link).searchParams.get("token");
  const raw = JSON.stringify(await store.consumeLoginToken(hashToken("nope")));
  assert.equal(raw, "null");
  assert.equal(await store.consumeLoginToken(hashToken(token)), "h@x.com");
});

test("sendLoginEmail: transport, dev link, production without SMTP", async () => {
  const sent = [];
  await sendLoginEmail({ to: "a@x.com", link: "http://l" }, { env: {}, transport: { sendMail: async (m) => sent.push(m) } });
  assert.match(sent[0].text, /http:\/\/l/);
  const dev = await sendLoginEmail({ to: "a@x.com", link: "http://l" }, { env: { NODE_ENV: "development" } });
  assert.equal(dev.devLink, "http://l");
  await assert.rejects(sendLoginEmail({ to: "a@x.com", link: "http://l" }, { env: { NODE_ENV: "production" } }), /SMTP_URL/);
});

test("google: PKCE challenge, url, code exchange, id token checks", async () => {
  const a = newAttempt();
  const u = new URL(authUrl({ clientId: "cid", redirectUri: "http://h/cb", ...a }));
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  assert.equal(u.searchParams.get("state"), a.state);
  assert.equal(u.searchParams.get("code_challenge"), a.challenge);

  let sentBody;
  const id = await exchangeCode({ code: "c", verifier: a.verifier, clientId: "cid", clientSecret: "s", redirectUri: "http://h/cb" }, async (_u, init) => ((sentBody = init.body), { ok: true, json: async () => ({ id_token: "tok" }) }));
  assert.equal(id, "tok");
  assert.equal(sentBody.get("code_verifier"), a.verifier);
  await assert.rejects(exchangeCode({ code: "c", verifier: "v", clientId: "c", clientSecret: "s", redirectUri: "r" }, async () => ({ ok: false, json: async () => ({}) })));

  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), alg: "RS256", use: "sig", kid: "k1" };
  const jwks = createLocalJWKSet({ keys: [jwk] });
  const mint = (claims, over = {}) =>
    new SignJWT({ nonce: "n1", email: "G@X.com", email_verified: true, name: "Gee", ...claims })
      .setProtectedHeader({ alg: "RS256", kid: "k1" })
      .setIssuer(over.iss ?? "https://accounts.google.com").setAudience(over.aud ?? "cid").setIssuedAt().setExpirationTime("5m").sign(privateKey);
  assert.deepEqual(await verifyIdToken(await mint({}), { clientId: "cid", nonce: "n1", jwks }), { email: "g@x.com", name: "Gee" });
  await assert.rejects(verifyIdToken(await mint({}), { clientId: "cid", nonce: "other", jwks }));
  await assert.rejects(verifyIdToken(await mint({}, { aud: "evil" }), { clientId: "cid", nonce: "n1", jwks }));
  await assert.rejects(verifyIdToken(await mint({}, { iss: "https://evil.com" }), { clientId: "cid", nonce: "n1", jwks }));
  await assert.rejects(verifyIdToken(await mint({ email_verified: false }), { clientId: "cid", nonce: "n1", jwks }));
});

test("sameOrigin needs a matching Origin header", () => {
  const req = (origin) => new Request("http://localhost:3000/api/x", { method: "POST", headers: origin ? { origin, host: "localhost:3000" } : { host: "localhost:3000" } });
  assert.equal(sameOrigin(req("http://localhost:3000"), {}), true);
  assert.equal(sameOrigin(req("http://evil.com"), {}), false);
  assert.equal(sameOrigin(req(null), {}), false);
});

test("store: email users, saved readings isolated per user, update in place, cap", async () => {
  const store = mem();
  const a = await store.upsertUserByEmail("a@x.com");
  const b = await store.upsertUserByEmail("b@x.com");
  assert.equal((await store.upsertUserByEmail("a@x.com")).id, a.id);
  const r1 = await store.saveReading(a.id, { key: "k", title: "T", data: { n: 1 } });
  const r2 = await store.saveReading(a.id, { key: "k", title: "T2", data: { n: 2 } });
  assert.equal(r1.id, r2.id);
  assert.equal((await store.listReadings(a.id)).length, 1);
  assert.equal((await store.getReading(a.id, r1.id)).data.n, 2);
  assert.equal(await store.getReading(b.id, r1.id), null);
  assert.equal(await store.deleteReading(b.id, r1.id), false);
  assert.equal(await store.deleteReading(a.id, r1.id), true);
  assert.equal((await store.listReadings(a.id)).length, 0);
  for (let i = 0; i < 55; i++) await store.saveReading(b.id, { key: `k${i}`, title: `t${i}`, data: {} });
  assert.equal((await store.listReadings(b.id)).length, 50);
});

import { adminEmails, isAdmin } from "../lib/auth/admin.js";
test("only addresses in ADMIN_EMAILS are admins, case-insensitively; nobody when unset", () => {
  const env = { ADMIN_EMAILS: " Me@x.com , other@x.com " };
  assert.deepEqual([...adminEmails(env)].sort(), ["me@x.com", "other@x.com"]);
  assert.equal(isAdmin({ email: "ME@X.COM" }, env), true);
  assert.equal(isAdmin({ email: "stranger@x.com" }, env), false);
  assert.equal(isAdmin(null, env), false);
  assert.equal(isAdmin({ email: "me@x.com" }, {}), false);
  assert.equal(isAdmin({ email: null }, { ADMIN_EMAILS: "," }), false);
});

test("email sign-in is on with an email server or in development, and can be switched off", async () => {
  const { emailSignInOn } = await import("../lib/auth/email.js");
  assert.equal(emailSignInOn({ NODE_ENV: "production" }), false);
  assert.equal(emailSignInOn({ NODE_ENV: "production", SMTP_URL: "smtp://x" }), true);
  assert.equal(emailSignInOn({ NODE_ENV: "development" }), true);
  assert.equal(emailSignInOn({ NODE_ENV: "development", EMAIL_SIGNIN: "off" }), false);
});
