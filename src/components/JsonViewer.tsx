import type { EditorView } from "@codemirror/view";
import { useEffect, useMemo, useState } from "react";
import { isPlainObject, type Json } from "../core/paths";
import { loadSample, openFile } from "../lib/actions";
import { selectHasOps, useStore } from "../state/store";
import { JsonEditor } from "./JsonEditor";
import { SearchBar } from "./SearchBar";

const fmt = (n: number) => n.toLocaleString();
const PASTE = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform) ? "Cmd+V" : "Ctrl+V";

function describeDoc(doc: Json | undefined) {
  if (doc === undefined) return "";
  if (Array.isArray(doc)) return `Array · ${fmt(doc.length)} item${doc.length === 1 ? "" : "s"}`;
  if (isPlainObject(doc)) {
    const n = Object.keys(doc).length;
    return `Object · ${fmt(n)} key${n === 1 ? "" : "s"}`;
  }
  return doc === null ? "null" : typeof doc;
}

export function JsonViewer() {
  const sourceText = useStore((s) => s.sourceText);
  const editSource = useStore((s) => s.editSource);
  const formatSource = useStore((s) => s.formatSource);
  const original = useStore((s) => s.original);
  const current = useStore((s) => s.current);
  const steps = useStore((s) => s.steps);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const doc = useStore((s) => s.doc);
  const setFindOpen = useStore((s) => s.setFindOpen);
  const hasOps = useStore(selectHasOps);
  const [sourceView, setSourceView] = useState<EditorView | null>(null);
  const [resultView, setResultView] = useState<EditorView | null>(null);

  const resultText = useMemo(() => (original ? JSON.stringify(current, null, 2) : ""), [original, current]);

  // With no steps the result is the source itself, so the Result tab edits the source directly.
  const showSource = view === "original" || !hasOps || steps.length === 0;
  const noMatches = !!original && current.length === 0;
  const activeView = showSource ? sourceView : noMatches ? null : resultView;
  const empty = sourceText === "";

  // An empty editor is focused, so Ctrl+V pastes straight into it.
  useEffect(() => {
    if (empty && sourceView && !sourceView.hasFocus) sourceView.focus();
  }, [empty, sourceView]);

  return (
    <section className="viewer">
      {!empty && (
        <div className="viewer-head">
          {hasOps && (
            <div className="segmented">
              <button className={view === "result" ? "on" : ""} onClick={() => setView("result")}>
                Result
              </button>
              <button className={view === "original" ? "on" : ""} onClick={() => setView("original")}>
                Original
              </button>
            </div>
          )}
          <span className="count">
            {!hasOps ? (
              describeDoc(doc)
            ) : (
              original &&
              (view === "result" ? (
                <>
                  Showing {fmt(current.length)} of {fmt(original.length)} items
                  {steps.length > 0 && ` · ${steps.length} step${steps.length > 1 ? "s" : ""} applied`}
                </>
              ) : (
                `${fmt(original.length)} items`
              ))
            )}
          </span>
          <button className="small ghost" onClick={() => setFindOpen(true)} title="Find in JSON (Ctrl+F)">
            Find
          </button>
          {showSource && (
            <button className="small" onClick={formatSource} title="Format JSON (Shift+Alt+F)">
              Format
            </button>
          )}
        </div>
      )}

      <div className="viewer-body">
        <div className={`pane ${empty ? "is-empty" : ""}`} hidden={!showSource}>
          <JsonEditor value={sourceText} onChange={editSource} onView={setSourceView} />
        </div>
        {hasOps && (
          <div className="pane" hidden={showSource}>
            {noMatches ? (
              <p className="empty">No items match. Remove a step or press Undo.</p>
            ) : (
              <JsonEditor value={resultText} readOnly onView={setResultView} />
            )}
          </div>
        )}
        {empty ? <EmptyState /> : <SearchBar view={activeView} doc={showSource ? sourceText : resultText} className="floating" />}
      </div>

      {!empty && <StatusBar showSource={showSource} />}
    </section>
  );
}

function StatusBar({ showSource }: { showSource: boolean }) {
  const error = useStore((s) => s.error);
  const steps = useStore((s) => s.steps);
  const setView = useStore((s) => s.setView);
  const doc = useStore((s) => s.doc);
  const hasOps = useStore(selectHasOps);

  if (showSource && error) {
    return (
      <div className="status-bar error">
        <span>
          Invalid JSON
          {error.line !== undefined && ` at line ${error.line}, column ${error.column}`}: {shortError(error.message)}
          {doc !== undefined && <span className="muted"> · Showing the last valid data</span>}
        </span>
      </div>
    );
  }
  if (doc === undefined) return <div className="status-bar" />;

  return (
    <div className="status-bar">
      {!hasOps ? (
        <span>Valid JSON</span>
      ) : showSource ? (
        <span>
          Editable
          {steps.length > 0 && ` · ${steps.length} step${steps.length > 1 ? "s" : ""} re-apply as you type`}
        </span>
      ) : (
        <span>
          Read-only result of {steps.length} step{steps.length > 1 ? "s" : ""}. Edit the data in{" "}
          <button className="link" onClick={() => setView("original")}>
            Original
          </button>
          .
        </span>
      )}
    </div>
  );
}

/** Drops V8's position suffix, which the line/column text already covers. */
function shortError(message: string) {
  return message.replace(/\s*(in JSON )?at position \d+.*$/i, "").replace(/\s*\(line \d+ column \d+\)/i, "");
}

/** Shown over the empty editor. Clicks outside the buttons reach the editor, so typing still works. */
function EmptyState() {
  return (
    <div className="empty-state">
      <h2>Paste JSON to get started</h2>
      <p className="muted">Press {PASTE}, open a file, or drop a .json file anywhere in this window.</p>
      <div className="row">
        <button onClick={openFile}>Open file</button>
        <button onClick={loadSample}>Use sample</button>
      </div>
      <p className="muted small">Lists of objects get filter, field and sort tools.</p>
    </div>
  );
}
