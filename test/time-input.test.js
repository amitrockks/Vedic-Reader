import test from "node:test";
import assert from "node:assert/strict";
import { formatTimeInput, padTimeInput } from "../lib/time-input.js";

test("digits typed on a phone keypad get colons added", () => {
  assert.equal(formatTimeInput("1"), "1");
  assert.equal(formatTimeInput("14"), "14");
  assert.equal(formatTimeInput("143"), "14:3");
  assert.equal(formatTimeInput("1430"), "14:30");
  assert.equal(formatTimeInput("14304"), "14:30:4");
  assert.equal(formatTimeInput("143045"), "14:30:45");
  assert.equal(formatTimeInput("1430459"), "14:30:45"); // extra digits are ignored
});

test("typing step by step, including the keyboard's own colon", () => {
  let v = "";
  for (const ch of "14:30:45") v = formatTimeInput(v + ch);
  assert.equal(v, "14:30:45");
  assert.equal(formatTimeInput("14:"), "14");
});

test("a hand-typed one-digit hour is kept, then padded when you leave the box", () => {
  assert.equal(formatTimeInput("6:45"), "6:45");
  assert.equal(padTimeInput("6:45"), "06:45");
  assert.equal(padTimeInput("6:5:9"), "06:05:09");
  assert.equal(padTimeInput("14:30"), "14:30");
  assert.equal(padTimeInput(""), "");
  assert.equal(padTimeInput("abc"), "abc");
});

test("letters and symbols are dropped", () => {
  assert.equal(formatTimeInput("1a4-3.0"), "14:30");
  assert.equal(formatTimeInput(null), "");
});
