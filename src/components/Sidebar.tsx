import { useMemo, useState } from "react";
import { discoverPaths } from "../core/paths";
import { useStore } from "../state/store";
import { FilterPanel } from "./FilterPanel";
import { FieldsPanel } from "./FieldsPanel";
import { SortPanel } from "./SortPanel";
import { StepsList } from "./StepsList";

const TABS = [
  { id: "filter", label: "Filter" },
  { id: "fields", label: "Fields" },
  { id: "sort", label: "Sort" },
] as const;

type Tab = (typeof TABS)[number]["id"];

export function Sidebar() {
  const original = useStore((s) => s.original);
  const current = useStore((s) => s.current);
  const steps = useStore((s) => s.steps);
  const [tab, setTab] = useState<Tab>("filter");
  const paths = useMemo(() => discoverPaths(current), [current]);

  // Panels remount after each step so their forms start fresh against the new data.
  const panelKey = `${tab}-${steps.length}`;

  return (
    <aside className="sidebar">
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      <div className="sidebar-body">
        {!original ? (
          <p className="muted small panel">Paste or open a JSON array to start filtering, picking keys and sorting.</p>
        ) : paths.length === 0 ? (
          <p className="muted small panel">No object keys found in the current items.</p>
        ) : tab === "filter" ? (
          <FilterPanel key={panelKey} paths={paths} />
        ) : tab === "sort" ? (
          <SortPanel key={panelKey} paths={paths} />
        ) : (
          <FieldsPanel key={panelKey} paths={paths} />
        )}
      </div>
      {original && <StepsList />}
    </aside>
  );
}
