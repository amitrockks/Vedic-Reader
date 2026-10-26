// Splits the model's markdown reading into sections so the page can show a table of contents.
// Pure string work, no React, so it is easy to test.

const plainTitle = (s) =>
  s
    .replace(/[*_`#]/g, "")
    .replace(/^\s*\d+[.)]\s*/, "") // "1. Chart signature" -> "Chart signature"
    .replace(/\s+/g, " ")
    .trim();

export function slugify(s) {
  return (
    plainTitle(s)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "section"
  );
}

/**
 * Returns [{ id, title, body }]. Text before the first heading becomes an untitled intro (title "").
 * Splits on the shallowest heading level that appears (# , ## or ###), ignoring headings inside code fences.
 * A heading that is still being streamed (no newline after it yet) is a complete section with an empty body.
 */
export function splitSections(markdown) {
  const lines = String(markdown ?? "").split("\n");
  let fence = false;
  const heads = [];
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const m = !fence && /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) heads.push({ i, level: m[1].length, title: plainTitle(m[2]) });
  });
  if (heads.length === 0) return markdown?.trim() ? [{ id: "reading", title: "", body: String(markdown).trim() }] : [];

  const level = Math.min(...heads.map((h) => h.level));
  const cuts = heads.filter((h) => h.level === level);
  const out = [];
  const intro = lines.slice(0, cuts[0].i).join("\n").trim();
  if (intro) out.push({ id: "intro", title: "", body: intro });

  const used = new Set(out.map((s) => s.id));
  cuts.forEach((h, k) => {
    const end = k + 1 < cuts.length ? cuts[k + 1].i : lines.length;
    let id = slugify(h.title);
    for (let n = 2; used.has(id); n++) id = `${slugify(h.title)}-${n}`;
    used.add(id);
    out.push({ id, title: h.title, body: lines.slice(h.i + 1, end).join("\n").trim() });
  });
  return out;
}
