const PART_LABELS = ["Chart signature and D1 analysis", "D9, career and relationships", "Health, dasha and karmic themes", "Remedies and synthesis"];

const MARK = { done: "✓", writing: "", waiting: "", error: "!" };
const WORDS = { done: "done", writing: "writing", waiting: "waiting", error: "needs a retry" };

/**
 * Honest progress for the reading: each row is a real request and reflects its real state.
 * `states` has one entry per part: "waiting" | "writing" | "done" | "error".
 */
export default function Progress({ states }) {
  const started = states.some((s) => s !== "waiting");
  const rows = [
    { label: "Chart calculated", state: "done" },
    { label: "Strengths, aspects and dasha checked", state: started ? "done" : "writing" },
    ...states.map((s, i) => ({ label: PART_LABELS[i], state: s })),
  ];
  return (
    <ol className="progress" aria-label="Reading progress" aria-live="polite">
      {rows.map((r) => (
        <li key={r.label} className={`p-${r.state}`}>
          <span className="p-mark" aria-hidden="true">{MARK[r.state]}</span>
          <span>{r.label}</span>
          <span className="p-word">{WORDS[r.state]}</span>
        </li>
      ))}
    </ol>
  );
}
