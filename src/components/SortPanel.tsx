import { useState } from "react";
import type { PathInfo } from "../core/paths";
import type { SortKey } from "../core/sort";
import { useStore } from "../state/store";
import { CloseIcon } from "./icons";
import { PathSelect } from "./PathSelect";

export function SortPanel({ paths }: { paths: PathInfo[] }) {
  const addStep = useStore((s) => s.addStep);
  const [keys, setKeys] = useState<SortKey[]>([{ path: "", dir: "asc" }]);
  const sortable = paths.filter((p) => !p.isParent);

  const update = (i: number, patch: Partial<SortKey>) =>
    setKeys((ks) => ks.map((k, idx) => (idx === i ? { ...k, ...patch } : k)));

  const ready = keys.some((k) => k.path);
  const apply = () => {
    if (!ready) return;
    addStep({ kind: "sort", keys: keys.filter((k) => k.path) });
    setKeys([{ path: "", dir: "asc" }]);
  };

  return (
    <div className="panel">
      <p className="muted small">Sort items by one or more keys. Empty values always go last.</p>
      {keys.map((k, i) => (
        <div className="condition" key={i}>
          {i > 0 && <span className="joiner">THEN BY</span>}
          <PathSelect paths={sortable} value={k.path} onChange={(path) => update(i, { path })} />
          <div className="row">
            <div className="segmented small grow">
              <button className={k.dir === "asc" ? "on" : ""} onClick={() => update(i, { dir: "asc" })}>
                Ascending
              </button>
              <button className={k.dir === "desc" ? "on" : ""} onClick={() => update(i, { dir: "desc" })}>
                Descending
              </button>
            </div>
            {keys.length > 1 && (
              <button
                className="icon"
                title="Remove sort key"
                aria-label="Remove sort key"
                onClick={() => setKeys((ks) => ks.filter((_, idx) => idx !== i))}
              >
                <CloseIcon />
              </button>
            )}
          </div>
        </div>
      ))}
      <button className="link" onClick={() => setKeys((ks) => [...ks, { path: "", dir: "asc" }])}>
        + Then by another key
      </button>
      <div className="panel-foot">
        <span />
        <button className="primary" disabled={!ready} onClick={apply}>
          Apply sort
        </button>
      </div>
    </div>
  );
}
