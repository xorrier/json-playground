import type { EditorView } from "@codemirror/view";
import { useMemo, useState } from "react";
import { isPlainObject, getPath, type Json } from "../core/paths";
import { loadSample, openFile } from "../lib/actions";
import { selectHasOps, useStore } from "../state/store";
import { CloseIcon } from "./icons";
import { JsonEditor } from "./JsonEditor";
import { SearchBar } from "./SearchBar";

const fmt = (n: number) => n.toLocaleString();

const PLACEHOLDER = 'Paste or type any JSON, for example\n[\n  { "name": "Asha", "age": 31 },\n  { "name": "Ben", "age": 27 }\n]';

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
  const arraySource = useStore((s) => s.arraySource);
  const current = useStore((s) => s.current);
  const steps = useStore((s) => s.steps);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const doc = useStore((s) => s.doc);
  const hasOps = useStore(selectHasOps);
  const [sourceView, setSourceView] = useState<EditorView | null>(null);
  const [resultView, setResultView] = useState<EditorView | null>(null);

  const resultText = useMemo(() => (original ? JSON.stringify(current, null, 2) : ""), [original, current]);

  // With no steps the result is the source array itself, so the Result tab edits the source directly.
  const showSource = view === "original" || !hasOps || (steps.length === 0 && arraySource === null);
  const noMatches = !!original && current.length === 0;
  const activeView = showSource ? sourceView : noMatches ? null : resultView;

  return (
    <section className="viewer">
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
        <SearchBar view={activeView} doc={showSource ? sourceText : resultText} />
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
        {showSource && (
          <button className="small" onClick={formatSource} disabled={!sourceText.trim()} title="Format JSON (Shift+Alt+F)">
            Format
          </button>
        )}
      </div>

      {showSource && sourceText === "" && <Welcome />}
      {showSource && <ListHint />}

      <div className="viewer-body">
        <div className="pane" hidden={!showSource}>
          <JsonEditor value={sourceText} onChange={editSource} placeholder={PLACEHOLDER} onView={setSourceView} />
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
      </div>

      <StatusBar showSource={showSource} />
    </section>
  );
}

function StatusBar({ showSource }: { showSource: boolean }) {
  const error = useStore((s) => s.error);
  const arraySource = useStore((s) => s.arraySource);
  const steps = useStore((s) => s.steps);
  const setView = useStore((s) => s.setView);
  const chooseArray = useStore((s) => s.chooseArray);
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

  const source = arraySource !== null && (
    <span className="muted">
      Using the list <code>{arraySource}</code> ·{" "}
      <button className="link" onClick={() => chooseArray(null)}>
        Edit the whole JSON
      </button>
    </span>
  );
  return (
    <div className="status-bar">
      {!hasOps ? (
        <span>Editable · Valid JSON</span>
      ) : showSource ? (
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
      {source}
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
        <b>Paste any JSON below</b>
        <span className="muted"> or drop a .json file anywhere in the window. Lists of objects get filter, field and sort tools.</span>
      </div>
      <div className="row">
        <button onClick={openFile}>Open file</button>
        <button onClick={loadSample}>Try sample data</button>
      </div>
    </div>
  );
}

/** For object documents: offer the lists of objects inside them for filtering, fields and sorting. */
function ListHint() {
  const pending = useStore((s) => s.pending);
  const chooseArray = useStore((s) => s.chooseArray);
  const fileName = useStore((s) => s.fileName) ?? "";
  // Hidden per file, so it stays hidden while typing.
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const lists = useMemo(() => {
    if (!pending) return [];
    return pending.candidates
      .filter((c) => {
        const v = getPath(pending.value, c.path);
        return Array.isArray(v) && v.some(isPlainObject);
      })
      .slice(0, 6);
  }, [pending]);
  if (!pending || lists.length === 0 || dismissedFor === fileName) return null;
  return (
    <div className="banner info hint">
      <div className="hint-text">
        <span>Filter, pick fields or sort a list in this JSON:</span>
        <div className="choices">
          {lists.map((c) => (
            <button key={c.path} className="small" onClick={() => chooseArray(c.path)}>
              <code>{c.path || "(root)"}</code> <span className="muted">· {fmt(c.length)} items</span>
            </button>
          ))}
        </div>
      </div>
      <button className="icon" title="Hide" aria-label="Hide" onClick={() => setDismissedFor(fileName)}>
        <CloseIcon />
      </button>
    </div>
  );
}
