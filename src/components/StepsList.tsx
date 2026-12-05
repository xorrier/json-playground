import { useMemo } from "react";
import { applyStep, describeStep } from "../core/steps";
import { useStore } from "../state/store";
import { CloseIcon } from "./icons";

export function StepsList() {
  const original = useStore((s) => s.original) ?? [];
  const steps = useStore((s) => s.steps);
  const removeStep = useStore((s) => s.removeStep);
  const undo = useStore((s) => s.undo);
  const reset = useStore((s) => s.reset);

  const counts = useMemo(() => {
    const out: number[] = [];
    let data = original;
    for (const step of steps) {
      data = applyStep(data, step);
      out.push(data.length);
    }
    return out;
  }, [original, steps]);

  return (
    <div className="steps">
      <div className="row between">
        <h3>Applied steps</h3>
        <span className="row">
          <button className="small ghost" onClick={undo} disabled={steps.length === 0} title="Undo last step (Ctrl+Z)">
            Undo
          </button>
          <button className="small ghost" onClick={reset} disabled={steps.length === 0} title="Back to original (Ctrl+R)">
            Reset
          </button>
        </span>
      </div>
      <ol>
        <li className="step origin">
          <span className="step-num" />
          <span className="step-text">Original data</span>
          <span className="step-count">{original.length.toLocaleString()}</span>
          <span className="step-remove" />
        </li>
        {steps.map((step, i) => (
          <li key={i} className={`step ${step.kind}`}>
            <span className="step-num">{i + 1}</span>
            <span className="step-text" title={describeStep(step)}>
              {describeStep(step)}
            </span>
            <span className="step-count">{counts[i].toLocaleString()}</span>
            <button className="icon step-remove" title="Remove this step" aria-label={`Remove step ${i + 1}`} onClick={() => removeStep(i)}>
              <CloseIcon />
            </button>
          </li>
        ))}
      </ol>
      {steps.length === 0 && <p className="muted small">No changes yet. Use the tools above.</p>}
    </div>
  );
}
