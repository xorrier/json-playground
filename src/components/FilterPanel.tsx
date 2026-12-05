import { Fragment, useMemo, useState } from "react";
import { filterItems, OPERATORS, operatorNeedsValue, type Condition, type FilterGroup } from "../core/filter";
import { discoverPaths, type PathInfo } from "../core/paths";
import { applyStep, applySteps, describeStep } from "../core/steps";
import { useStore } from "../state/store";
import { CloseIcon } from "./icons";
import { PathSelect } from "./PathSelect";

const emptyRow = (): Condition => ({ path: "", op: "eq", value: "" });

export function FilterPanel({ paths: currentPaths }: { paths: PathInfo[] }) {
  const original = useStore((s) => s.original);
  const current = useStore((s) => s.current);
  const steps = useStore((s) => s.steps);
  const addStep = useStore((s) => s.addStep);
  const replaceStep = useStore((s) => s.replaceStep);
  const removeStep = useStore((s) => s.removeStep);
  const [match, setMatch] = useState<FilterGroup["match"]>("all");
  const [rows, setRows] = useState<Condition[]>([emptyRow()]);
  /** Index of the filter step being edited, or null when adding a new filter. */
  const [editing, setEditing] = useState<number | null>(null);

  // An edited filter runs on the data as it was before that step.
  const base = useMemo(
    () => (editing === null || !original ? current : applySteps(original, steps.slice(0, editing))),
    [editing, original, steps, current],
  );
  const paths = useMemo(() => (editing === null ? currentPaths : discoverPaths(base)), [editing, currentPaths, base]);

  const filters = steps.flatMap((step, index) => (step.kind === "filter" ? [{ step, index }] : []));
  const counts = useMemo(() => {
    const out: number[] = [];
    let data = original ?? [];
    for (const step of steps) {
      data = applyStep(data, step);
      out.push(data.length);
    }
    return out;
  }, [original, steps]);

  const group: FilterGroup = { match, conditions: rows };
  const ready = rows.some((r) => r.path && (!operatorNeedsValue(r.op) || r.value !== ""));
  const preview = useMemo(
    () => (ready ? filterItems(base, { match, conditions: rows }).length : null),
    [base, match, rows, ready],
  );

  const update = (i: number, patch: Partial<Condition>) =>
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const startNew = () => {
    setEditing(null);
    setMatch("all");
    setRows([emptyRow()]);
  };

  const edit = (index: number) => {
    const step = steps[index];
    if (step.kind !== "filter") return;
    setEditing(index);
    setMatch(step.group.match);
    setRows(step.group.conditions.map((c) => ({ ...c })));
  };

  const apply = () => {
    if (!ready) return;
    const conditions = rows.filter((r) => r.path && (!operatorNeedsValue(r.op) || r.value !== ""));
    const step = { kind: "filter" as const, group: { ...group, conditions } };
    if (editing === null) addStep(step);
    else replaceStep(editing, step);
    startNew();
  };

  return (
    <div className="panel">
      {filters.length > 0 && (
        <div className="active-filters">
          <h4>Active filters</h4>
          {filters.map(({ step, index }, n) => (
            <Fragment key={index}>
              {n > 0 && <span className="op-word between">AND</span>}
            <div className={`active-filter ${editing === index ? "on" : ""}`}>
              <span className="active-filter-text" title={describeStep(step)}>
                {describeStep(step)
                  .replace(/^Filter: /, "")
                  .split(/ (AND|OR) /)
                  .map((part, k) => (k % 2 ? <span key={k} className="op-word">{part}</span> : part))}
              </span>
              <span className="step-count">{counts[index].toLocaleString()}</span>
              <button className="link" onClick={() => (editing === index ? startNew() : edit(index))}>
                {editing === index ? "Cancel" : "Edit"}
              </button>
              <button className="icon" title="Remove this filter" aria-label="Remove this filter" onClick={() => removeStep(index)}>
                <CloseIcon />
              </button>
            </div>
            </Fragment>
          ))}
        </div>
      )}

      <p className="muted small">
        {editing === null ? (filters.length > 0 ? "Add another filter (AND). For OR, edit a filter and add a condition." : "Keep only the items that match your conditions.") : "Editing filter. Steps after it re-run when you update."}
      </p>

      {rows.length > 1 && (
        <div className="match-toggle">
          Match
          <div className="segmented small">
            <button className={match === "all" ? "on" : ""} onClick={() => setMatch("all")}>
              ALL
            </button>
            <button className={match === "any" ? "on" : ""} onClick={() => setMatch("any")}>
              ANY
            </button>
          </div>
          of these conditions
        </div>
      )}

      {rows.map((row, i) => {
        const info = paths.find((p) => p.path === row.path);
        const isBool = info?.types.length === 1 && info.types[0] === "boolean";
        const isNum = info?.types.includes("number");
        return (
          <div className="condition" key={i}>
            {i > 0 && <span className="joiner">{match === "all" ? "AND" : "OR"}</span>}
            <PathSelect paths={paths} value={row.path} onChange={(path) => update(i, { path })} />
            <div className="row">
              <select value={row.op} onChange={(e) => update(i, { op: e.target.value as Condition["op"] })}>
                {OPERATORS.map((o) => (
                  <option key={o.op} value={o.op}>
                    {o.label}
                  </option>
                ))}
              </select>
              {rows.length > 1 && (
                <button
                  className="icon"
                  title="Remove condition"
                  aria-label="Remove condition"
                  onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))}
                >
                  <CloseIcon />
                </button>
              )}
            </div>
            {operatorNeedsValue(row.op) &&
              (isBool ? (
                <select value={row.value} onChange={(e) => update(i, { value: e.target.value })}>
                  <option value="">Choose…</option>
                  <option value="true">true</option>
                  <option value="false">false</option>
                </select>
              ) : (
                <input
                  value={row.value}
                  placeholder={isNum ? "Number, e.g. 30" : "Value"}
                  inputMode={isNum ? "decimal" : "text"}
                  onChange={(e) => update(i, { value: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && apply()}
                />
              ))}
          </div>
        );
      })}

      <button className="link" onClick={() => setRows((rs) => [...rs, emptyRow()])}>
        + Add condition
      </button>

      <div className="panel-foot">
        <span className="muted small">
          {preview === null ? "Pick a key to see a preview" : `${preview} of ${base.length} items match`}
        </span>
        <button className="primary" disabled={!ready} onClick={apply}>
          {editing === null ? "Apply filter" : "Update filter"}
        </button>
      </div>
    </div>
  );
}
