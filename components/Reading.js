"use client";

import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import { splitSections } from "../lib/sections.js";

/**
 * The first answer, shown as a document: a table of contents plus one block per section.
 * `aside` is the chart panel, which sits beside the text on wide screens.
 */
export default function Reading({ text, streaming, aside }) {
  const sections = useMemo(() => splitSections(text), [text]);
  const titled = sections.filter((s) => s.title);
  const [active, setActive] = useState("");

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const seen = new Map();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const first = titled.find((s) => seen.get(s.id));
        if (first) setActive(first.id);
      },
      { rootMargin: "-90px 0px -60% 0px" },
    );
    titled.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [titled.map((s) => s.id).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const last = sections.length - 1;
  const waiting = streaming && !text;

  return (
    <div className="reading-layout">
      <aside className="side">
        {aside}
        {titled.length > 1 && (
          <nav className="toc" aria-label="Sections of the reading">
            <p className="toc-title">In this reading</p>
            <ol>
              {titled.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} aria-current={active === s.id ? "location" : undefined}>{s.title}</a>
                </li>
              ))}
            </ol>
          </nav>
        )}
      </aside>

      <article className="reading" aria-busy={streaming}>
        {waiting && (
          <div className="skeleton" role="status" aria-label="Preparing your reading">
            <p className="skeleton-note">Reading your charts… the first words appear in a few seconds.</p>
            <i /><i /><i style={{ width: "70%" }} />
          </div>
        )}
        {sections.map((s, i) => (
          <section key={s.id} id={s.id} className={s.title ? "r-section" : "r-intro"}>
            {s.title && <h2>{s.title}</h2>}
            <ReactMarkdown>{s.body}</ReactMarkdown>
            {streaming && i === last && <span className="writing" role="status">Writing…</span>}
          </section>
        ))}
      </article>
    </div>
  );
}
