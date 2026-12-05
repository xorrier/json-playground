import type { EditorView } from "@codemirror/view";
import { useMemo, useState } from "react";
import { loadSample, openFile } from "../lib/actions";
import { useStore } from "../state/store";
import { JsonEditor } from "./JsonEditor";
import { SearchBar } from "./SearchBar";

const fmt = (n: number) => n.toLocaleString();

const PLACEHOLDER = '[\n  { "name": "Asha", "age": 31 },\n  { "name": "Ben", "age": 27 }\n]';

export function JsonViewer() {
  const sourceText = useStore((s) => s.sourceText);
  const editSource = useStore((s) => s.editSource);
  const formatSource = useStore((s) => s.formatSource);
  const original = useStore((s) => s.original);
  const arraySource = useStore((s) => s.arraySource);
  const current = useStore((s) => s.current);
  const steps = useStore((s) => s.steps);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const [sourceView, setSourceView] = useState<EditorView | null>(null);
  const [resultView, setResultView] = useState<EditorView | null>(null);

  const resultText = useMemo(() => (original ? JSON.stringify(current, null, 2) : ""), [original, current]);

  // With no steps the result is the source array itself, so the Result tab edits the source directly.
  const showSource = view === "original" || !original || (steps.length === 0 && arraySource === null);
  const noMatches = !!original && current.length === 0;
  const activeView = showSource ? sourceView : noMatches ? null : resultView;

  return (
    <section className="viewer">
      <div className="viewer-head">
        <div className="segmented">
          <button className={view === "result" ? "on" : ""} onClick={() => setView("result")}>
            Result
          </button>
          <button className={view === "original" ? "on" : ""} onClick={() => setView("original")}>
            Original
          </button>
        </div>
        <SearchBar view={activeView} doc={showSource ? sourceText : resultText} />
        <span className="count">
          {original &&
            (view === "result" ? (
              <>
                Showing {fmt(current.length)} of {fmt(original.length)} items
                {steps.length > 0 && ` · ${steps.length} step${steps.length > 1 ? "s" : ""} applied`}
              </>
            ) : (
              `${fmt(original.length)} items`
            ))}
        </span>
        {showSource && (
          <button className="small" onClick={formatSource} disabled={!sourceText.trim()} title="Format JSON (Shift+Alt+F)">
            Format
          </button>
        )}
      </div>

      {showSource && sourceText === "" && <Welcome />}
      {showSource && <ArrayChoice />}

      <div className="viewer-body">
        <div className="pane" hidden={!showSource}>
          <JsonEditor value={sourceText} onChange={editSource} placeholder={PLACEHOLDER} onView={setSourceView} />
        </div>
        {original && (
          <div className="pane" hidden={showSource}>
            {noMatches ? (
              <p className="empty">No items match. Remove a step or press Undo.</p>
            ) : (
              <JsonEditor value={resultText} readOnly onView={setResultView} />
            )}
          </div>
        )}
      </div>

      <StatusBar showSource={showSource} />
    </section>
  );
}

function StatusBar({ showSource }: { showSource: boolean }) {
  const error = useStore((s) => s.error);
  const original = useStore((s) => s.original);
  const arraySource = useStore((s) => s.arraySource);
  const steps = useStore((s) => s.steps);
  const setView = useStore((s) => s.setView);

  if (showSource && error) {
    return (
      <div className="status-bar error">
        <span>
          Invalid JSON
          {error.line !== undefined && ` at line ${error.line}, column ${error.column}`}: {shortError(error.message)}
          {original && <span className="muted"> · Showing the last valid data</span>}
        </span>
      </div>
    );
  }
  if (!original) return <div className="status-bar" />;

  const source = arraySource === null ? null : arraySource === "" ? "Using the whole object as one item" : `Using array "${arraySource}"`;
  return (
    <div className="status-bar">
      {showSource ? (
        <span>
          Editable
          {steps.length > 0 && ` · ${steps.length} step${steps.length > 1 ? "s" : ""} re-apply as you type`}
        </span>
      ) : (
        <span>
          Read-only result of {steps.length > 0 ? `${steps.length} step${steps.length > 1 ? "s" : ""}` : "the chosen array"}. Edit the data in{" "}
          <button className="link" onClick={() => setView("original")}>
            Original
          </button>
          .
        </span>
      )}
      {source && <span className="muted">{source}</span>}
    </div>
  );
}

/** Drops V8's position suffix, which the line/column text already covers. */
function shortError(message: string) {
  return message.replace(/\s*(in JSON )?at position \d+.*$/i, "").replace(/\s*\(line \d+ column \d+\)/i, "");
}

function Welcome() {
  return (
    <div className="banner">
      <div>
        <b>Paste a JSON array below</b>
        <span className="muted"> or drop a .json file anywhere in the window.</span>
      </div>
      <div className="row">
        <button onClick={openFile}>Open file</button>
        <button onClick={loadSample}>Try sample data</button>
      </div>
    </div>
  );
}

function ArrayChoice() {
  const pending = useStore((s) => s.pending);
  const chooseArray = useStore((s) => s.chooseArray);
  if (!pending) return null;
  return (
    <div className="banner info">
      <div>
        <b>This JSON is an object, not an array.</b> Which list do you want to work with?
      </div>
      <div className="choices">
        {pending.candidates.map((c) => (
          <button key={c.path} onClick={() => chooseArray(c.path)}>
            <code>{c.path}</code> <span className="muted">· {fmt(c.length)} items</span>
          </button>
        ))}
        <button onClick={() => chooseArray("")}>Use the whole object as one item</button>
      </div>
    </div>
  );
}
