import { json } from "@codemirror/lang-json";
import { goToNextChunk, goToPreviousChunk, MergeView } from "@codemirror/merge";
import { Annotation } from "@codemirror/state";
import { EditorView, placeholder } from "@codemirror/view";
import { basicSetup } from "@uiw/react-codemirror";
import { useEffect, useMemo, useRef, useState } from "react";
import { diffJson, sortKeysDeep, type JsonChange } from "../core/diff";
import { parseJson } from "../core/parse";
import type { Json } from "../core/paths";
import { openCompareFile } from "../lib/actions";
import { locateJsonPath } from "../lib/jsonLocate";
import { useStore, type Side } from "../state/store";
import { ChevronDownIcon, ChevronUpIcon } from "./icons";
import { editorTheme, lintJson } from "./JsonEditor";

const External = Annotation.define<boolean>();
const LABEL: Record<Side, string> = { left: "Before", right: "After" };
const MAX_LISTED = 500;

const layout = EditorView.theme({
  "&": { fontSize: "13px" },
  "&.cm-focused": { outline: "none" },
  ".cm-gutters": { borderRight: "none" },
});

const preview = (v: Json | undefined) => {
  const s = JSON.stringify(v) ?? "";
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
};

export function CompareView() {
  const theme = useStore((s) => s.theme);
  const compare = useStore((s) => s.compare);
  const setCompareText = useStore((s) => s.setCompareText);
  const hasSource = useStore((s) => s.sourceText.trim() !== "");
  const original = useStore((s) => s.original);
  const current = useStore((s) => s.current);
  const steps = useStore((s) => s.steps);
  const fileName = useStore((s) => s.fileName);

  const hostRef = useRef<HTMLDivElement>(null);
  const mergeRef = useRef<MergeView | null>(null);
  const [chunkCount, setChunkCount] = useState(0);
  const [listOpen, setListOpen] = useState(true);

  // The editors are rebuilt when the theme changes; their text always comes from the store.
  useEffect(() => {
    if (!hostRef.current) return;
    const { compare } = useStore.getState();
    const side = (s: Side, hint: string) => ({
      doc: compare[s].text,
      extensions: [
        basicSetup({ highlightSelectionMatches: false, autocompletion: false }),
        json(),
        lintJson,
        layout,
        editorTheme(theme),
        placeholder(hint),
        EditorView.updateListener.of((u) => {
          if (u.docChanged && !u.transactions.some((t) => t.annotation(External))) {
            useStore.getState().setCompareText(s, u.state.doc.toString());
          }
        }),
      ],
    });
    const view = new MergeView({
      a: side("left", "Paste the first JSON here, or use Open"),
      b: side("right", "Paste the JSON to compare with here, or use Open"),
      parent: hostRef.current,
      highlightChanges: true,
      gutter: true,
      collapseUnchanged: { margin: 3, minSize: 8 },
    });
    mergeRef.current = view;
    return () => {
      view.destroy();
      mergeRef.current = null;
    };
  }, [theme]);

  // Push text that changed outside the editors (open file, format, swap…) into them.
  useEffect(() => {
    const view = mergeRef.current;
    if (!view) return;
    for (const [s, editor] of [
      ["left", view.a],
      ["right", view.b],
    ] as const) {
      const doc = editor.state.doc.toString();
      const text = compare[s].text;
      if (doc !== text) {
        editor.dispatch({ changes: { from: 0, to: doc.length, insert: text }, annotations: External.of(true) });
      }
    }
  }, [compare]);

  // Diffing waits until typing pauses.
  const [settled, setSettled] = useState(compare);
  useEffect(() => {
    const t = setTimeout(() => {
      setSettled(compare);
      setChunkCount(mergeRef.current?.chunks.length ?? 0);
    }, 300);
    return () => clearTimeout(t);
  }, [compare]);

  const left = useMemo(() => (settled.left.text.trim() ? parseJson(settled.left.text) : null), [settled.left.text]);
  const right = useMemo(() => (settled.right.text.trim() ? parseJson(settled.right.text) : null), [settled.right.text]);
  const changes = useMemo(
    () => (left?.ok && right?.ok ? diffJson(left.value, right.value) : null),
    [left, right],
  );
  const counts = useMemo(() => {
    const c = { added: 0, removed: 0, changed: 0 };
    changes?.forEach((ch) => c[ch.kind]++);
    return c;
  }, [changes]);

  const both = (fn: (text: string) => string) => {
    for (const s of ["left", "right"] as const) {
      const text = useStore.getState().compare[s].text;
      if (text.trim()) setCompareText(s, fn(text));
    }
  };
  const reformat = (sortKeys: boolean) => {
    const bad = (["left", "right"] as const).filter((s) => {
      const t = compare[s].text;
      return t.trim() && !parseJson(t).ok;
    });
    if (bad.length) {
      useStore.getState().notify(`Fix the JSON in ${bad.map((s) => LABEL[s]).join(" and ")} first`, "error");
      return;
    }
    both((t) => {
      const v = JSON.parse(t) as Json;
      return JSON.stringify(sortKeys ? sortKeysDeep(v) : v, null, 2);
    });
  };
  const swap = () => {
    const { left, right } = useStore.getState().compare;
    setCompareText("left", right.text, right.name);
    setCompareText("right", left.text, left.name);
  };
  const fromEditor = (s: Side) => setCompareText(s, useStore.getState().sourceText, fileName ?? "Editor");
  const originalVsResult = () => {
    if (!original) return;
    setCompareText("left", JSON.stringify(original, null, 2), "Original");
    setCompareText("right", JSON.stringify(current, null, 2), `Result of ${steps.length} step${steps.length === 1 ? "" : "s"}`);
  };

  const nav = (dir: 1 | -1) => {
    const view = mergeRef.current;
    if (!view) return;
    const editor = view.b.hasFocus ? view.b : view.a.hasFocus ? view.a : view.b;
    (dir === 1 ? goToNextChunk : goToPreviousChunk)(editor);
    editor.focus();
  };

  const jump = (change: JsonChange) => {
    const view = mergeRef.current;
    if (!view) return;
    let focus: EditorView | null = null;
    for (const editor of change.kind === "removed" ? [view.b, view.a] : [view.a, view.b]) {
      const text = editor.state.doc.toString();
      const exact = locateJsonPath(text, change.keys);
      const range = exact ?? locateJsonPath(text, change.keys.slice(0, -1));
      if (!range) continue;
      editor.dispatch({
        selection: exact ? { anchor: range.from, head: range.to } : { anchor: range.from },
        effects: EditorView.scrollIntoView(range.from, { y: "center" }),
      });
      if (exact) focus = editor;
    }
    focus?.focus();
  };

  const total = changes?.length ?? 0;
  let summary: React.ReactNode;
  if (!left || !right) summary = <span className="muted">Add JSON on both sides to compare.</span>;
  else if (!left.ok || !right.ok) summary = <span className="warn">Fix the invalid JSON to see what changed.</span>;
  else if (total === 0)
    summary = (
      <span className="ok">
        No differences{chunkCount > 0 ? " in values. Only formatting or key order differs." : "."}
      </span>
    );
  else
    summary = (
      <span>
        <b>
          {total.toLocaleString()} difference{total === 1 ? "" : "s"}
        </b>
        <span className="muted">
          {" · "}
          {[
            counts.changed && `${counts.changed} changed`,
            counts.added && `${counts.added} added`,
            counts.removed && `${counts.removed} removed`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
    );

  return (
    <section className="compare">
      <div className="viewer-head compare-bar">
        <span className="compare-summary">{summary}</span>
        <span className="row">
          <button className="icon" title="Previous difference" aria-label="Previous difference" disabled={chunkCount === 0} onClick={() => nav(-1)}>
            <ChevronUpIcon />
          </button>
          <button className="icon" title="Next difference" aria-label="Next difference" disabled={chunkCount === 0} onClick={() => nav(1)}>
            <ChevronDownIcon />
          </button>
        </span>
        <span className="grow" />
        {original && steps.length > 0 && (
          <button className="small" onClick={originalVsResult} title="Compare the loaded list with the result of your steps">
            Original vs result
          </button>
        )}
        <button className="small" onClick={() => reformat(false)} title="Pretty-print both sides">
          Format
        </button>
        <button
          className="small"
          onClick={() => reformat(true)}
          title="Pretty-print both sides with object keys in A–Z order, so only real changes stand out"
        >
          Sort keys
        </button>
        <button className="small" onClick={swap} title="Swap Before and After">
          Swap
        </button>
      </div>

      <div className="compare-heads">
        {(["left", "right"] as const).map((s) => {
          const parsed = s === "left" ? left : right;
          return (
            <div key={s} className="compare-head">
              <span className="side-label">{LABEL[s]}</span>
              {compare[s].name && <span className="file-name">{compare[s].name}</span>}
              {parsed && !parsed.ok && (
                <span className="warn small" title={parsed.error}>
                  Invalid JSON{parsed.line !== undefined && ` at line ${parsed.line}`}
                </span>
              )}
              <span className="grow" />
              <button className="small ghost" onClick={() => openCompareFile(s)}>
                Open
              </button>
              {hasSource && (
                <button className="small ghost" onClick={() => fromEditor(s)} title="Use the JSON from the Edit tab">
                  From editor
                </button>
              )}
              <button className="small ghost" disabled={!compare[s].text} onClick={() => setCompareText(s, "", null)}>
                Clear
              </button>
            </div>
          );
        })}
      </div>

      <div className="compare-editors json-editor" ref={hostRef} />

      {changes && total > 0 && (
        <div className={`changes ${listOpen ? "open" : ""}`}>
          <button className="changes-head" onClick={() => setListOpen((o) => !o)} aria-expanded={listOpen}>
            {listOpen ? <ChevronDownIcon /> : <ChevronUpIcon />}
            Changes by path
            <span className="muted">{total.toLocaleString()}</span>
            <span className="grow" />
            <span className="muted small">Click a change to jump to it</span>
          </button>
          {listOpen && (
            <ol className="change-list">
              {changes.slice(0, MAX_LISTED).map((c, i) => (
                <li key={i}>
                  <button className={`change ${c.kind}`} onClick={() => jump(c)}>
                    <span className="change-kind">{c.kind}</span>
                    <code className="change-path">{c.path || "(root)"}</code>
                    <span className="change-value">
                      {c.kind === "changed" ? (
                        <>
                          <span className="before">{preview(c.before)}</span> → <span className="after">{preview(c.after)}</span>
                        </>
                      ) : (
                        <span className={c.kind === "added" ? "after" : "before"}>{preview(c.kind === "added" ? c.after : c.before)}</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
              {total > MAX_LISTED && <li className="muted small">Showing the first {MAX_LISTED} changes.</li>}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
