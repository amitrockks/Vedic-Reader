import { readFileSync } from "node:fs";
import path from "node:path";

const cache = new Map();
export function loadPrompt(name) {
  if (!cache.has(name)) {
    cache.set(name, readFileSync(path.join(process.cwd(), "lib", "prompts", name), "utf8"));
  }
  return cache.get(name);
}
