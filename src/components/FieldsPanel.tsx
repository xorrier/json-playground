import { useMemo, useState } from "react";
import { discoverPaths } from "../core/paths";
import { applySteps, type Step } from "../core/steps";
import { useStore } from "../state/store";

const isUnder = (path: string, parent: string) => path.startsWith(parent + ".");
const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf(".")));
const name = (path: string) => path.slice(path.lastIndexOf(".") + 1);
const isFieldsStep = (s: Step) => s.kind === "pick" || s.kind === "remove";

/** Unchecked fields for a saved step: the removed paths, or for "keep" every top-most path that isn't kept. */
function removedFrom(step: Step | undefined, all: string[]): Set<string> {
  if (!step || !isFieldsStep(step)) return new Set();
  if (step.kind === "remove") return new Set(step.paths);
  if (step.kind !== "pick") return new Set();
  const kept = step.paths;
  const keptOrInside = (p: string) => kept.some((k) => p === k || isUnder(p, k));
  const holdsKept = (p: string) => kept.some((k) => isUnder(k, p));
  return new Set(all.filter((p) => !keptOrInside(p) && !holdsKept(p) && (parentOf(p) === "" || holdsKept(parentOf(p)))));
}

/**
 * All fields start checked; unchecking a field drops it from every item right away. The panel owns a single
 * fields step, so removed fields stay in the list (unchecked) and can be checked again at any time.
 */
export function FieldsPanel() {
  const original = useStore((s) => s.original);
  const steps = useStore((s) => s.steps);
  const addStep = useStore((s) => s.addStep);
  const replaceStep = useStore((s) => s.replaceStep);
  const removeStep = useStore((s) => s.removeStep);
  const [search, setSearch] = useState("");

  let index = -1;
  steps.forEach((s, i) => isFieldsStep(s) && (index = i));
  const step = index >= 0 ? steps[index] : undefined;

  // Fields are listed from the data as it was before the fields step, so removed ones still show.
  const base = useMemo(
    () => (original ? applySteps(original, index >= 0 ? steps.slice(0, index) : steps) : []),
    [original, steps, index],
  );
  const paths = useMemo(() => discoverPaths(base), [base]);
  const all = useMemo(() => paths.map((p) => p.path), [paths]);
  const topLevel = useMemo(() => all.filter((p) => !p.includes(".")), [all]);
  const objectOnly = useMemo(
    () => new Set(paths.filter((p) => p.types.length === 1 && p.types[0] === "object").map((p) => p.path)),
    [paths],
  );

  const [removed, setRemovedState] = useState<Set<string>>(() => removedFrom(step, all));
  // Re-read the selection when the step changes outside this panel (Undo, Reset, removed in the steps list).
  const [committed, setCommitted] = useState(step);
  if (step !== committed) {
    setCommitted(step);
    setRemovedState(removedFrom(step, all));
  }

  const keptFor = (set: Set<string>) => {
    const out: string[] = [];
    for (const path of all) {
      if (out.some((k) => isUnder(path, k))) continue;
      if (set.has(path) || [...set].some((r) => isUnder(path, r))) continue;
      if (![...set].some((r) => isUnder(r, path))) out.push(path);
    }
    return out;
  };

  const setRemoved = (next: Set<string>) => {
    setRemovedState(next);
    const removedList = all.filter((p) => next.has(p));
    const kept = keptFor(next);
    if (removedList.length > 0 && kept.length === 0) return; // nothing would be left; wait for a valid selection
    if (removedList.length === 0) {
      if (index >= 0) {
        setCommitted(undefined);
        removeStep(index);
      }
      return;
    }
    // "Keep" rebuilds parents as objects, so it only matches "remove" when those parents are always objects.
    const keepIsSafe = kept.every((k) => {
      for (let p = parentOf(k); p; p = parentOf(p)) if (!objectOnly.has(p)) return false;
      return true;
    });
    const nextStep: Step =
      keepIsSafe && kept.length < removedList.length ? { kind: "pick", paths: kept } : { kind: "remove", paths: removedList };
    setCommitted(nextStep);
    if (index >= 0) replaceStep(index, nextStep);
    else addStep(nextStep);
  };

  const isRemoved = (path: string) => removed.has(path) || [...removed].some((r) => isUnder(path, r));
  const hasRemovedChild = (path: string) => [...removed].some((r) => isUnder(r, path));

  const toggle = (path: string) => {
    const next = new Set(removed);
    if (next.has(path)) next.delete(path);
    else {
      next.add(path);
      for (const r of next) if (isUnder(r, path)) next.delete(r);
    }
    setRemoved(next);
  };

  /** Keep only `path`: drop every sibling along the way down to it. */
  const only = (path: string) => {
    const chain = new Set<string>([""]);
    for (let p = parentOf(path); p; p = parentOf(p)) chain.add(p);
    setRemoved(new Set(all.filter((p) => chain.has(parentOf(p)) && p !== path && !isUnder(path, p))));
  };

  const query = search.trim().toLowerCase();
  const visible = query ? paths.filter((p) => p.path.toLowerCase().includes(query)) : paths;
  const removedCount = all.filter((p) => removed.has(p)).length;
  const keptCount = all.filter((p) => !isRemoved(p)).length;
  const nothingKept = removedCount > 0 && keptFor(removed).length === 0;

  if (paths.length === 0) return <p className="muted small panel">No object keys found in the current items.</p>;

  return (
    <div className="panel">
      <p className="muted small">Uncheck the fields you don't need. Changes apply right away to every item.</p>
      <input placeholder="Search fields" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="row between small">
        <span className="muted">
          {keptCount} of {all.length} fields kept
        </span>
        <span className="row">
          <button className="link" onClick={() => setRemoved(new Set())}>
            All
          </button>
          <button className="link" onClick={() => setRemoved(new Set(topLevel))}>
            None
          </button>
          <button className="link" onClick={() => setRemoved(new Set(keptFor(removed)))}>
            Invert
          </button>
        </span>
      </div>
      <div className="key-list">
        {visible.length === 0 && <p className="muted small">No fields match.</p>}
        {visible.map((p) => {
          const inherited = !removed.has(p.path) && isRemoved(p.path);
          const checked = !isRemoved(p.path);
          const depth = query ? 0 : p.path.split(".").length - 1;
          return (
            <label
              key={p.path}
              className={`key-item ${inherited ? "implied" : ""} ${checked ? "" : "off"}`}
              style={{ paddingLeft: 8 + depth * 16 }}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={inherited}
                ref={(el) => {
                  if (el) el.indeterminate = checked && p.isParent && hasRemovedChild(p.path);
                }}
                onChange={() => toggle(p.path)}
              />
              <span className="key-name">{query ? p.path : name(p.path)}</span>
              <button
                className="link only"
                title={`Keep only ${p.path}`}
                onClick={(e) => {
                  e.preventDefault();
                  only(p.path);
                }}
              >
                Only
              </button>
              <span className="type-badge">{p.types.join(" | ")}</span>
            </label>
          );
        })}
      </div>
      <p className={`small ${nothingKept ? "warn" : "muted"}`}>
        {nothingKept
          ? "Keep at least one field. Nothing was changed."
          : removedCount > 0
            ? `${removedCount} field${removedCount === 1 ? "" : "s"} removed. Check them again to bring them back.`
            : "All fields are kept."}
      </p>
    </div>
  );
}
