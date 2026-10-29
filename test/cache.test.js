import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cacheKey, createCache } from "../lib/cache.js";

const input = { d1: { lagnaSign: 1, planets: [] }, d9: { lagnaSign: 2, planets: [] }, birth: { date: "2000-01-01", time: "12:00", place: "X" }, gender: "male" };
const msgs = [{ role: "user", content: "hello" }];

test("the key depends on the chart, birth details, conversation and part, and on nothing else", () => {
  const k = cacheKey(input, msgs, 1);
  assert.equal(k, cacheKey({ ...input }, [...msgs], 1));
  assert.notEqual(k, cacheKey(input, msgs, 2));
  assert.notEqual(k, cacheKey(input, msgs, undefined));
  assert.notEqual(k, cacheKey({ ...input, gender: "female" }, msgs, 1));
  assert.notEqual(k, cacheKey({ ...input, birth: { ...input.birth, time: "12:00:30" } }, msgs, 1));
  assert.notEqual(k, cacheKey(input, [{ role: "user", content: "hello!" }], 1));
  assert.match(k, /^[0-9a-f]{64}$/);
});

test("get and set round-trip; unknown keys miss", () => {
  const c = createCache({ dir: ":memory:" });
  const key = cacheKey(input, msgs, 1);
  assert.equal(c.get(key), null);
  c.set(key, "text");
  assert.equal(c.get(key), "text");
  c.set(key, "newer");
  assert.equal(c.get(key), "newer");
});

test("entries expire after the configured number of days", () => {
  let t = 1_000_000;
  const c = createCache({ dir: ":memory:", ttlDays: 1, now: () => t });
  c.set("k", "text");
  t += 23 * 3600 * 1000;
  assert.equal(c.get("k"), "text");
  t += 2 * 3600 * 1000;
  assert.equal(c.get("k"), null);
});

test("answers survive a restart (file on disk)", () => {
  const dir = mkdtempSync(join(tmpdir(), "reading-cache-"));
  try {
    const path = join(dir, "nested", "readings");
    const key = cacheKey(input, msgs, 1);
    createCache({ dir: path }).set(key, "saved");
    assert.equal(createCache({ dir: path }).get(key), "saved"); // a new instance, as after a restart
    assert.equal(createCache({ dir: path }).get("../../etc/passwd"), null); // only hash keys are read
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a database that cannot be opened turns the cache off instead of breaking the app", () => {
  const dir = mkdtempSync(join(tmpdir(), "reading-cache-"));
  try {
    writeFileSync(join(dir, "afile"), "x"); // a file where a folder is needed
    const c = createCache({ dir: join(dir, "afile", "sub") });
    assert.equal(c.enabled, false);
    assert.equal(c.get("k"), null);
    c.set("k", "x"); // no throw
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a damaged cache file counts as a miss, and old files are swept out", () => {
  const dir = mkdtempSync(join(tmpdir(), "reading-cache-"));
  try {
    let t = 1_000_000_000;
    const c = createCache({ dir, ttlDays: 1, now: () => t });
    const key = cacheKey(input, msgs, 1);
    writeFileSync(join(dir, `${key}.json`), "{ not json");
    assert.equal(c.get(key), null);
    c.set(key, "good");
    assert.equal(c.get(key), "good");
    t += 2 * 24 * 3600 * 1000;
    for (let i = 0; i < 50; i++) c.set(cacheKey(input, msgs, 100 + i), "new"); // triggers the sweep
    assert.equal(c.get(key), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
