import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
  const res = await streamReading(input, msgs, fakeLLM(calls), 4);
  assert.equal(await res.text(), "ok");
  await streamReading(input, msgs, fakeLLM(calls));
  assert.equal(calls[0].system.length, 3);
  assert.match(calls[0].system[2], /## 9\. Remedies/);
  assert.equal(calls[1].system.length, 2);
});
