// Adds the 3D chart page's small edits to files you already have. Safe to run twice: edits already in place are skipped,
// and nothing is written unless every edit in a file can be placed. Run from the project folder: node apply/apply-3d.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = process.cwd();
const edits = JSON.parse(readFileSync(join(here, "edits.json"), "utf8"));
let failed = 0;

for (const [file, list] of Object.entries(edits)) {
  const path = join(root, file);
  if (!existsSync(path)) { console.log(`MISSING  ${file} (run this from the project folder)`); failed++; continue; }
  let text = readFileSync(path, "utf8");
  let changed = false, bad = false;
  for (const e of list) {
    if (text.includes(e.done)) { console.log(`skip     ${file}: ${e.name} (already there)`); continue; }
    const n = text.split(e.find).length - 1;
    if (n !== 1) { console.log(`PROBLEM  ${file}: ${e.name} (found ${n} matches of the text I expected once; your copy differs from mine)`); bad = true; continue; }
    text = text.replace(e.find, () => e.replace);
    changed = true;
    console.log(`edit     ${file}: ${e.name}`);
  }
  if (bad) { failed++; console.log(`         ${file} left unchanged`); continue; }
  if (changed) writeFileSync(path, text);
}

// Styles
const css = readFileSync(join(here, "3d.css"), "utf8");
const cssPath = join(root, "app/globals.css");
const cur = readFileSync(cssPath, "utf8");
if (cur.includes("/* 3D chart page.")) console.log("skip     app/globals.css: 3D styles (already there)");
else { writeFileSync(cssPath, cur.replace(/\s*$/, "\n") + "\n" + css); console.log("edit     app/globals.css: 3D styles"); }

console.log(failed ? `\n${failed} file(s) need a manual look. Send me the PROBLEM lines.` : "\nAll edits applied.");
process.exit(failed ? 1 : 0);
