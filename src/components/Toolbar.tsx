import { copyResult, openFile, saveResult } from "../lib/actions";
import { useStore } from "../state/store";
import { MoonIcon, SunIcon } from "./icons";

export function Toolbar() {
  const original = useStore((s) => s.original);
  const fileName = useStore((s) => s.fileName);
  const modified = useStore((s) => s.modified);
  const hasText = useStore((s) => s.sourceText !== "");
  const steps = useStore((s) => s.steps);
  const undo = useStore((s) => s.undo);
  const reset = useStore((s) => s.reset);
  const theme = useStore((s) => s.theme);
  const toggleTheme = useStore((s) => s.toggleTheme);
  const loaded = original !== null;
  const name = fileName ?? (hasText ? "Untitled" : null);

  return (
    <header className="toolbar">
      <div className="brand">
        <span className="app-name">JSON Playground</span>
        {name && (
          <span className="file-name" title={modified ? "Edited since it was opened" : undefined}>
            {name}
            {modified && <span className="edited"> · edited</span>}
          </span>
        )}
      </div>
      <div className="row">
        <button onClick={openFile} title="Open a .json file (Ctrl+O)">
          Open
        </button>
        <span className="sep" />
        <button onClick={undo} disabled={steps.length === 0} title="Undo last step (Ctrl+Z)">
          Undo
        </button>
        <button onClick={reset} disabled={steps.length === 0} title="Back to original (Ctrl+R)">
          Reset
        </button>
        <span className="sep" />
        <button onClick={copyResult} disabled={!loaded} title="Copy result (Ctrl+Shift+C)">
          Copy
        </button>
        <button className="primary" onClick={saveResult} disabled={!loaded} title="Save result as .json (Ctrl+S)">
          Save
        </button>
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
