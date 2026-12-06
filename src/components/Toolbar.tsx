import { copyResult, openFile, saveResult } from "../lib/actions";
import { selectHasOps, useStore } from "../state/store";
import { MoonIcon, SidebarIcon, SunIcon } from "./icons";

export function Toolbar() {
  const hasOps = useStore(selectHasOps);
  const hasData = useStore((s) => s.doc !== undefined);
  const fileName = useStore((s) => s.fileName);
  const modified = useStore((s) => s.modified);
  const hasText = useStore((s) => s.sourceText !== "");
  const theme = useStore((s) => s.theme);
  const toggleTheme = useStore((s) => s.toggleTheme);
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const mode = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);
  const name = hasText ? (fileName ?? "Untitled") : null;
  const editing = mode === "edit";

  return (
    <header className="toolbar">
      <div className="brand">
        {editing && hasOps && (
          <button
            className={`icon ${sidebarOpen ? "on" : ""}`}
            onClick={toggleSidebar}
            title={`${sidebarOpen ? "Hide" : "Show"} the tools panel (Ctrl+B)`}
            aria-label="Toggle tools panel"
            aria-pressed={sidebarOpen}
          >
            <SidebarIcon open={sidebarOpen} />
          </button>
        )}
        <span className="app-name">JSON Playground</span>
        <div className="segmented small mode-switch" role="tablist">
          <button role="tab" aria-selected={editing} className={editing ? "on" : ""} onClick={() => setMode("edit")}>
            Edit
          </button>
          <button
            role="tab"
            aria-selected={!editing}
            className={editing ? "" : "on"}
            onClick={() => setMode("compare")}
            title="Compare two JSON documents"
          >
            Compare
          </button>
        </div>
        {editing && name && (
          <span className="file-name" title={modified ? "Edited since it was opened" : undefined}>
            {name}
            {modified && <span className="edited"> · edited</span>}
          </span>
        )}
      </div>
      <div className="row">
        {editing && (
          <>
            <button onClick={openFile} title="Open a .json file (Ctrl+O)">
              Open
            </button>
            <button onClick={copyResult} disabled={!hasData} title="Copy to clipboard (Ctrl+Shift+C)">
              Copy
            </button>
            <button className="primary" onClick={saveResult} disabled={!hasData} title="Save as .json (Ctrl+S)">
              Save
            </button>
          </>
        )}
        <button
          className="icon"
          onClick={toggleTheme}
          title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          aria-label="Toggle theme"
        >
          {theme === "dark" ? <SunIcon /> : <MoonIcon />}
        </button>
      </div>
    </header>
  );
}
