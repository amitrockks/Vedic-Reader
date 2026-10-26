const LABELS = ["Birth details", "Your charts", "Reading"];

/** Three genuinely sequential steps. `current` is 1-3; earlier steps are done and step 1 can be reopened. */
export default function Steps({ current, onEditDetails }) {
  return (
    <ol className="steps" aria-label="Progress">
      {LABELS.map((label, i) => {
        const n = i + 1;
        const state = n < current ? "done" : n === current ? "current" : "todo";
        const inner = (
          <>
            <span className="step-n" aria-hidden="true">{state === "done" ? "✓" : n}</span>
            <span>{label}</span>
          </>
        );
        return (
          <li key={label} className={`step ${state}`} aria-current={state === "current" ? "step" : undefined}>
            {n === 1 && state === "done" && onEditDetails ? (
              <button type="button" className="step-link" onClick={onEditDetails}>{inner}</button>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ol>
  );
}
