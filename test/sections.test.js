import { test } from "node:test";
import assert from "node:assert/strict";
import { splitSections, slugify } from "../lib/sections.js";

test("splits on the shallowest heading level and strips numbering and emphasis", () => {
  const md = "Namaste.\n\n## 1. Chart signature\nLagna is Leo.\n\n### Detail\nmore\n\n## **2. D1 analysis**\nSun in 10th.";
  const s = splitSections(md);
  assert.deepEqual(s.map((x) => [x.id, x.title]), [["intro", ""], ["chart-signature", "Chart signature"], ["d1-analysis", "D1 analysis"]]);
  assert.match(s[1].body, /### Detail/); // deeper headings stay inside their section
  assert.equal(s[0].body, "Namaste.");
});

test("works when the model uses ### or # as its top level", () => {
  assert.equal(splitSections("### A\nx\n### B\ny").length, 2);
  assert.equal(splitSections("# A\nx\n## sub\n# B\ny").length, 2);
});

test("no headings: one untitled section; empty input: none", () => {
  assert.deepEqual(splitSections("just text"), [{ id: "reading", title: "", body: "just text" }]);
  assert.deepEqual(splitSections(""), []);
  assert.deepEqual(splitSections(undefined), []);
});

test("duplicate titles get unique ids; headings inside code fences are ignored", () => {
  const s = splitSections("## Notes\na\n## Notes\nb\n```\n## not a heading\n```");
  assert.deepEqual(s.map((x) => x.id), ["notes", "notes-2"]);
  assert.match(s[1].body, /not a heading/);
});

test("a heading still streaming is a section with an empty body", () => {
  const s = splitSections("## Chart signature\nDone.\n## Career and fin");
  assert.equal(s.length, 2);
  assert.equal(s[1].title, "Career and fin");
  assert.equal(s[1].body, "");
});

test("slugify", () => {
  assert.equal(slugify("7. Dasha & timing!"), "dasha-timing");
  assert.equal(slugify("***"), "section");
});
