import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPrompt } from "../lib/prompts.js";

test("the interpretation prompt asks the model to label how firm each claim is", () => {
  const prompt = loadPrompt("interpretation.md");
  assert.match(prompt, /standard, widely recognised one/);
  assert.match(prompt, /your own reading|your own interpretation|it is your interpretation/);
  assert.match(prompt, /partly formed/);
  assert.match(prompt, /every house it rules/);
  assert.match(prompt, /do not claim one/);
});
