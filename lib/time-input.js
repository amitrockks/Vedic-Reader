// The birth-time box on phones: the numeric keypad has no ":" key, so typing digits is enough and colons are added.
// "1430" -> "14:30", "143045" -> "14:30:45". Typing "6:45" by hand also works and is padded to "06:45" when you leave the box.

/** Format what was typed so far. */
export function formatTimeInput(raw) {
  const text = String(raw ?? "");
  if (/^\d:/.test(text)) return text.replace(/[^\d:]/g, "").slice(0, 8); // typed by hand with a one-digit hour
  const d = text.replace(/\D/g, "").slice(0, 6);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 6)].filter(Boolean).join(":");
}

/** Pad a finished time ("6:5" -> "06:05") when the box loses focus. Anything unrecognised is returned unchanged. */
export function padTimeInput(value) {
  const m = String(value ?? "").match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/);
  if (!m) return value;
  return [m[1], m[2], m[3]].filter((x) => x !== undefined).map((x) => x.padStart(2, "0")).join(":");
}
