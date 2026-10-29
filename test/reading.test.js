import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCache } from "../lib/cache.js";
import { streamReading, partInstruction, READING_PARTS, READING_SECTIONS, FIRST_MESSAGE } from "../lib/reading.js";

const sample = JSON.parse(readFileSync(new URL("./fixtures/sample.json", import.meta.url)));

const fakeLLM = (calls) => ({
  streamText: (args) => {
    calls.push(args);
    return (async function* () { yield "ok"; })();
  },
});

test("the parts cover every section exactly once, in order", () => {
  assert.deepEqual(READING_PARTS.flat(), READING_SECTIONS.map((_, i) => i + 1));
});

test("each part asks for only its own sections, with numbered headings", () => {
  const text = partInstruction(2);
  assert.match(text, /## 3\. D9 analysis/);
  assert.match(text, /## 5\. Marriage and relationships/);
  assert.doesNotMatch(text, /## 6\./);
  assert.throws(() => partInstruction(9));
});

test("a part request adds the instruction after the chart data; a normal request does not", async () => {
  const calls = [];
  const input = { d1: { lagnaSign: sample.D1.lagnaSign, planets: sample.D1.planets }, d9: { lagnaSign: sample.D9.lagnaSign, planets: sample.D9.planets }, birth: { date: "2000-01-01", time: "12:00", place: "X" } };
  const msgs = [{ role: "user", content: FIRST_MESSAGE }];
  const res = await streamReading(input, msgs, fakeLLM(calls), 4, { cache: createCache({ dir: ":memory:" }) });
  assert.equal(await res.text(), "ok");
  await streamReading(input, msgs, fakeLLM(calls), undefined, { cache: createCache({ dir: ":memory:" }) });
  assert.equal(calls[0].system.length, 3);
  assert.match(calls[0].system[2], /## 9\. Remedies/);
  assert.equal(calls[1].system.length, 2);
});

const chartInput = () => ({
  d1: { lagnaSign: sample.D1.lagnaSign, planets: sample.D1.planets },
  d9: { lagnaSign: sample.D9.lagnaSign, planets: sample.D9.planets },
  birth: { date: "2000-01-01", time: "12:00", place: "X" },
});
const first = [{ role: "user", content: FIRST_MESSAGE }];

test("a finished answer is saved and reused without calling the AI again", async () => {
  const cache = createCache({ dir: ":memory:" });
  const calls = [];
  const a = await streamReading(chartInput(), first, fakeLLM(calls), 1, { cache });
  assert.equal(a.headers.get("X-Cache"), "miss");
  assert.equal(await a.text(), "ok");
  const b = await streamReading(chartInput(), first, fakeLLM(calls), 1, { cache });
  assert.equal(b.headers.get("X-Cache"), "hit");
  assert.equal(await b.text(), "ok");
  assert.equal(calls.length, 1); // the second request never reached the model
  // a different part, or a different conversation, is a different answer
  await (await streamReading(chartInput(), first, fakeLLM(calls), 2, { cache })).text();
  assert.equal(calls.length, 2);
});

test("fresh skips the saved answer and replaces it", async () => {
  const cache = createCache({ dir: ":memory:" });
  const calls = [];
  await (await streamReading(chartInput(), first, fakeLLM(calls), 1, { cache })).text();
  const again = await streamReading(chartInput(), first, fakeLLM(calls), 1, { cache, fresh: true });
  assert.equal(again.headers.get("X-Cache"), "miss");
  await again.text();
  assert.equal(calls.length, 2);
});

test("an answer that is interrupted part-way is not saved", async () => {
  const cache = createCache({ dir: ":memory:" });
  const breaking = { streamText: () => (async function* () { yield "half"; throw new Error("network"); })() };
  const res = await streamReading(chartInput(), first, breaking, 1, { cache });
  assert.match(await res.text(), /interrupted/);
  const calls = [];
  const next = await streamReading(chartInput(), first, fakeLLM(calls), 1, { cache });
  assert.equal(next.headers.get("X-Cache"), "miss");
  assert.equal(calls.length, 1);
});
