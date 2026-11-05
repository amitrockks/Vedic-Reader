import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getLLM, streamToResponse } from "../lib/llm/index.js";
import { toGeminiContents } from "../lib/llm/gemini.js";
import { extractCharts } from "../lib/extract.js";
import { errorResponse } from "../lib/reading.js";

const fx = JSON.parse(readFileSync(new URL("./fixtures/sample.json", import.meta.url)));

test("defaults to Anthropic", () => {
  const llm = getLLM("read", {});
  assert.equal(llm.provider, "anthropic");
  assert.match(llm.model, /^claude/);
});

test("MODEL_PROVIDER switches everything, and a per-job override wins", () => {
  assert.equal(getLLM("read", { MODEL_PROVIDER: "gemini" }).provider, "gemini");
  const env = { MODEL_PROVIDER: "anthropic", EXTRACT_PROVIDER: "gemini", EXTRACT_MODEL: "my-model" };
  assert.deepEqual([getLLM("extract", env).provider, getLLM("extract", env).model], ["gemini", "my-model"]);
  assert.equal(getLLM("read", env).provider, "anthropic");
});

test("unknown provider gives a readable error", () => {
  assert.throws(() => getLLM("read", { MODEL_PROVIDER: "nope" }), /Unknown provider "nope"/);
});

test("Gemini message mapping uses the 'model' role", () => {
  assert.deepEqual(toGeminiContents([{ role: "user", content: "hi" }, { role: "assistant", content: "yo" }]), [
    { role: "user", parts: [{ text: "hi" }] },
    { role: "model", parts: [{ text: "yo" }] },
  ]);
});

test("streamToResponse streams chunks and survives a mid-stream failure", async () => {
  async function* ok() { yield "Hello "; yield "world"; }
  assert.equal(await streamToResponse(ok()).text(), "Hello world");
  async function* bad() { yield "Partial"; throw new Error("boom"); }
  const text = await streamToResponse(bad()).text();
  assert.match(text, /^Partial/);
  assert.match(text, /interrupted/);
  let called = 0;
  await streamToResponse(bad(), {}, () => { called++; }).text();
  assert.equal(called, 1); // the caller is told, so it can refund the request
});

// A fake model that returns the sample chart, optionally with a wrong lagna on the first try.
function fakeLLM({ failFirst }) {
  const calls = [];
  const good = {
    charts: ["D1", "D9"].map((n) => ({
      name: n,
      lagnaSign: fx[n].lagnaSign,
      houses: Array.from({ length: 12 }, (_, i) => ({
        house: i + 1,
        printedSign: fx[n].printedSigns[i],
        planets: fx[n].planets.filter((p) => p.house === i + 1).map(({ planet, degree, retrograde }) => ({ planet, degree: degree ?? null, retrograde: Boolean(retrograde) })),
      })),
    })),
  };
  return {
    calls,
    async extractJson(args) {
      calls.push(args.text);
      if (failFirst && calls.length === 1) return { charts: good.charts.map((c) => ({ ...c, lagnaSign: c.lagnaSign === 3 ? 4 : c.lagnaSign })) };
      return good;
    },
  };
}

test("extraction retries once with feedback when the checks fail, then succeeds", async () => {
  const llm = fakeLLM({ failFirst: true });
  const results = await extractCharts("AAAA", "image/png", llm);
  assert.equal(llm.calls.length, 2);
  assert.match(llm.calls[1], /previous attempt failed/);
  assert.ok(results.every((r) => r.errors.length === 0));
});

test("extraction does not retry when the first read is clean", async () => {
  const llm = fakeLLM({ failFirst: false });
  await extractCharts("AAAA", "image/png", llm);
  assert.equal(llm.calls.length, 1);
});

test("config errors are shown, provider errors are hidden", async () => {
  const shown = Object.assign(new Error("GEMINI_API_KEY is not set."), { status: 500, expose: true });
  assert.match((await errorResponse(shown).json()).error, /GEMINI_API_KEY/);
  const hidden = Object.assign(new Error("401 invalid x-api-key"), { status: 401 });
  const res = errorResponse(hidden);
  assert.equal(res.status, 401);
  assert.doesNotMatch((await res.json()).error, /x-api-key/);
});

import { openWithRetry } from "../lib/llm/gemini.js";

const busy = () => Object.assign(new Error("busy"), { status: 503 });
const streamOf = (...xs) => (async function* () { yield* xs; })();

test("openWithRetry retries a busy start, then succeeds", async () => {
  let calls = 0;
  const { first } = await openWithRetry(async () => (++calls < 3 ? Promise.reject(busy()) : streamOf("a")), { model: "m", delays: [1, 1], sleep: async () => {} });
  assert.equal(calls, 3);
  assert.equal(first.value, "a");
});

test("openWithRetry uses the fallback model on the last attempt and gives up after that", async () => {
  const used = [];
  await assert.rejects(
    openWithRetry(async (m) => (used.push(m), Promise.reject(busy())), { model: "main", fallbackModel: "backup", delays: [1, 1], sleep: async () => {} }),
    /busy/,
  );
  assert.deepEqual(used, ["main", "main", "backup"]);
});

test("openWithRetry does not retry other errors", async () => {
  let calls = 0;
  await assert.rejects(openWithRetry(async () => (calls++, Promise.reject(Object.assign(new Error("bad key"), { status: 401 }))), { model: "m", delays: [1], sleep: async () => {} }), /bad key/);
  assert.equal(calls, 1);
});

import { isDailyQuota, suggestedDelayMs } from "../lib/llm/gemini.js";

test("a daily quota 429 is recognised and a per-minute one is not", () => {
  assert.equal(isDailyQuota({ status: 429, message: "Quota exceeded for metric generate_content_free_tier_requests, limit: 20 per day" }), true);
  assert.equal(isDailyQuota({ status: 429, message: "Quota exceeded: RequestsPerMinutePerProjectPerModel" }), false);
  assert.equal(isDailyQuota({ status: 503, message: "per day" }), false);
});

test("the wait Google asks for is read from the error", () => {
  assert.equal(suggestedDelayMs({ message: 'x "retryDelay":"23s" y' }), 23000);
  assert.equal(suggestedDelayMs({ message: "Please retry in 4.2s." }), 4200);
  assert.equal(suggestedDelayMs({ message: "nothing" }), null);
});

test("openWithRetry does not retry a daily quota, and waits as long as Google asks on a per-minute 429", async () => {
  let calls = 0;
  const daily = Object.assign(new Error("429 per day limit"), { status: 429 });
  await assert.rejects(openWithRetry(async () => (calls++, Promise.reject(daily)), { model: "m", delays: [1, 1], sleep: async () => {} }), (e) => e.quota === "day");
  assert.equal(calls, 1);
  const slept = [];
  const minute = Object.assign(new Error('rate "retryDelay":"7s"'), { status: 429 });
  let n = 0;
  await openWithRetry(async () => (++n < 2 ? Promise.reject(minute) : streamOf("a")), { model: "m", delays: [1, 1], sleep: async (ms) => slept.push(ms) });
  assert.deepEqual(slept, [7500]);
});
