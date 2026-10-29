// Server-side cache of finished readings, so the same chart never asks the AI for the same text twice.
// One small JSON file per answer in data/readings/ (no database, no native packages). The cache must
// never break the app: any file problem is treated as "not cached".
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DAY_MS = 24 * 60 * 60 * 1000;
const PRUNE_EVERY = 50; // sets between sweeps for expired files

/**
 * Identifies one answer: this exact chart and birth details, this exact conversation, this part.
 * (The reading depends on nothing else the user typed.)
 */
export function cacheKey(input, messages, part) {
  const { d1, d9, birth, gender, positions } = input;
  const text = JSON.stringify({ d1, d9, birth, gender, positions, messages, part: part ?? 0 });
  return createHash("sha256").update(text).digest("hex");
}

const noCache = { enabled: false, get: () => null, set: () => {}, close: () => {} };

/** `dir: ":memory:"` keeps entries in memory only (used by tests). */
export function createCache({ dir = process.env.READING_CACHE_DIR || "data/readings", ttlDays, now = Date.now } = {}) {
  if (process.env.READING_CACHE === "off") return noCache;
  const ttl = (ttlDays ?? Number(process.env.READING_CACHE_DAYS || 30)) * DAY_MS;
  const fresh = (entry) => entry && typeof entry.text === "string" && now() - entry.createdAt < ttl;

  if (dir === ":memory:") {
    const m = new Map();
    return {
      enabled: true,
      get: (key) => (fresh(m.get(key)) ? m.get(key).text : null),
      set: (key, text) => void m.set(key, { text, createdAt: now() }),
      close: () => {},
    };
  }

  try {
    mkdirSync(dir, { recursive: true });
  } catch (err) {
    console.warn(`Reading cache disabled (${err.message}).`);
    return noCache;
  }
  const file = (key) => join(dir, `${key}.json`);
  const read = (path) => {
    try {
      return JSON.parse(readFileSync(path, "utf8"));
    } catch {
      return null; // missing or damaged: treat as not cached
    }
  };
  let sets = 0;
  return {
    enabled: true,
    get(key) {
      if (!/^[0-9a-f]{64}$/.test(key)) return null;
      const entry = read(file(key));
      return fresh(entry) ? entry.text : null;
    },
    set(key, text) {
      if (!/^[0-9a-f]{64}$/.test(key)) return;
      try {
        const tmp = `${file(key)}.${process.pid}.tmp`;
        writeFileSync(tmp, JSON.stringify({ text, createdAt: now() }));
        renameSync(tmp, file(key)); // atomic: a reader never sees half a file
        if (++sets % PRUNE_EVERY === 0) {
          for (const name of readdirSync(dir)) {
            if (name.endsWith(".json") && !fresh(read(join(dir, name)))) unlinkSync(join(dir, name));
          }
        }
      } catch (err) {
        console.warn(`Could not save to the reading cache (${err.message}).`);
      }
    },
    close() {},
  };
}

let shared;
/** The cache used by the app; created on first use. */
export const getCache = () => (shared ??= createCache());
