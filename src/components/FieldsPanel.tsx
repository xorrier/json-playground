import { useMemo, useState } from "react";
import type { PathInfo } from "../core/paths";
import type { Step } from "../core/steps";
import { useStore } from "../state/store";

const isUnder = (path: string, parent: string) => path.startsWith(parent + ".");
const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf(".")));
const name = (path: string) => path.slice(path.lastIndexOf(".") + 1);

/**
 * All fields start checked; unchecking a field drops it. On apply the shorter equivalent step is saved:
 * "Keep keys" for the checked fields or "Remove keys" for the unchecked ones.
 */
export function FieldsPanel({ paths }: { paths: PathInfo[] }) {
  const addStep = useStore((s) => s.addStep);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  const all = useMemo(() => paths.map((p) => p.path), [paths]);
  const topLevel = useMemo(() => all.filter((p) => !p.includes(".")), [all]);
  const objectOnly = useMemo(
    () => new Set(paths.filter((p) => p.types.length === 1 && p.types[0] === "object").map((p) => p.path)),
    [paths],
  );

  const isRemoved = (path: string) => removed.has(path) || [...removed].some((r) => isUnder(path, r));
  const hasRemovedChild = (path: string) => [...removed].some((r) => isUnder(r, path));

  // Smallest set of paths that are fully kept.
  const kept = useMemo(() => {
    const out: string[] = [];
    for (const path of all) {
      if (out.some((k) => isUnder(path, k))) continue;
      if (removed.has(path) || [...removed].some((r) => isUnder(path, r))) continue;
      if (![...removed].some((r) => isUnder(r, path))) out.push(path);
    }
    return out;
  }, [all, removed]);
  const removedList = useMemo(() => all.filter((p) => removed.has(p)), [all, removed]);

  const toggle = (path: string) =>
    setRemoved((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else {
        next.add(path);
        for (const r of next) if (isUnder(r, path)) next.delete(r);
      }
      return next;
    });

  /** Keep only `path`: drop every sibling along the way down to it. */
  const only = (path: string) => {
    const chain = new Set<string>([""]);
    for (let p = parentOf(path); p; p = parentOf(p)) chain.add(p);
    setRemoved(new Set(all.filter((p) => chain.has(parentOf(p)) && p !== path && !isUnder(path, p))));
  };

  const apply = () => {
    if (removedList.length === 0 || kept.length === 0) return;
    // "Keep" rebuilds parents as objects, so it only matches "remove" when those parents are always objects.
    const keepIsSafe = kept.every((k) => {
      for (let p = parentOf(k); p; p = parentOf(p)) if (!objectOnly.has(p)) return false;
      return true;
    });
    const step: Step =
      keepIsSafe && kept.length < removedList.length ? { kind: "pick", paths: kept } : { kind: "remove", paths: removedList };
    addStep(step);
  };

  const query = search.trim().toLowerCase();
  const visible = query ? paths.filter((p) => p.path.toLowerCase().includes(query)) : paths;
  const changed = removedList.length;
  const keptCount = all.filter((p) => !isRemoved(p)).length;

  return (
    <div className="panel">
      <p className="muted small">Uncheck the fields you don't need. They are dropped from every item.</p>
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
          <button className="link" onClick={() => setRemoved(new Set(kept))}>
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
            <label key={p.path} className={`key-item ${inherited ? "implied" : ""}`} style={{ paddingLeft: 8 + depth * 16 }}>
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
      <div className="panel-foot">
        <span className="muted small">{changed > 0 && kept.length === 0 ? "Keep at least one field" : ""}</span>
        <button className="primary" disabled={changed === 0 || kept.length === 0} onClick={apply}>
          {changed === 0 ? "Remove fields" : `Remove ${changed} field${changed === 1 ? "" : "s"}`}
        </button>
      </div>
    </div>
  );
}
