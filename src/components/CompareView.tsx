import { json } from "@codemirror/lang-json";
import { goToNextChunk, goToPreviousChunk, MergeView } from "@codemirror/merge";
import { search } from "@codemirror/search";
import { Annotation } from "@codemirror/state";
import { EditorView, placeholder } from "@codemirror/view";
import { basicSetup } from "@uiw/react-codemirror";
import { useEffect, useMemo, useRef, useState } from "react";
import { diffJson, sortKeysDeep } from "../core/diff";
import { parseJson } from "../core/parse";
import type { Json } from "../core/paths";
import { openCompareFile } from "../lib/actions";
import { searchHighlight } from "../lib/searchHighlight";
import { useStore, type Side } from "../state/store";
import { ChevronDownIcon, ChevronUpIcon } from "./icons";
import { editorTheme, formatOnPaste, lintJson } from "./JsonEditor";
import { SearchBar } from "./SearchBar";

const External = Annotation.define<boolean>();
const LABEL: Record<Side, string> = { left: "Before", right: "After" };

const layout = EditorView.theme({
  "&": { fontSize: "13px" },
  "&.cm-focused": { outline: "none" },
  ".cm-gutters": { borderRight: "none" },
});

/** Pasted JSON gets the same layout as opened files: formatted, keys A–Z. */
const canonical = (text: string) => {
  try {
    return JSON.stringify(sortKeysDeep(JSON.parse(text) as Json), null, 2);
  } catch {
    return null;
  }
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
  const [editors, setEditors] = useState<Record<Side, EditorView> | null>(null);
  const [active, setActive] = useState<Side>("right");
  const [chunkCount, setChunkCount] = useState(0);

  // The editors are rebuilt when the theme changes; their text always comes from the store.
  useEffect(() => {
    if (!hostRef.current) return;
    const { compare } = useStore.getState();
    const side = (s: Side, hint: string) => ({
      doc: compare[s].text,
      extensions: [
        basicSetup({ highlightSelectionMatches: false, autocompletion: false, searchKeymap: false }),
        json(),
        search(),
        searchHighlight,
        lintJson,
        layout,
        editorTheme(theme),
        placeholder(hint),
        formatOnPaste(canonical),
        EditorView.updateListener.of((u) => {
          if (u.focusChanged && u.view.hasFocus) setActive(s);
          if (u.docChanged && !u.transactions.some((t) => t.annotation(External))) {
            useStore.getState().typeCompareText(s, u.state.doc.toString());
          }
        }),
      ],
    });
    const view = new MergeView({
      a: side("left", "Paste the original JSON here, open a file or drop one"),
      b: side("right", "Paste the changed JSON here, open a file or drop one"),
      parent: hostRef.current,
      highlightChanges: true,
      gutter: true,
      collapseUnchanged: { margin: 3, minSize: 8 },
    });
    mergeRef.current = view;
    setEditors({ left: view.a, right: view.b });
    return () => {
      view.destroy();
      mergeRef.current = null;
      setEditors(null);
    };
  }, [theme]);

  // Push text that changed outside the editors (open file, drop, from editor…) into them.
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
  const changes = useMemo(() => (left?.ok && right?.ok ? diffJson(left.value, right.value) : null), [left, right]);

  const fromEditor = (s: Side) => setCompareText(s, useStore.getState().sourceText, fileName ?? "Editor");
  const originalVsResult = () => {
    if (!original) return;
    setCompareText("left", JSON.stringify(original), "Original");
    setCompareText("right", JSON.stringify(current), `Result of ${steps.length} step${steps.length === 1 ? "" : "s"}`);
  };

  const nav = (dir: 1 | -1) => {
    const view = mergeRef.current;
    if (!view) return;
    const editor = view.a.hasFocus ? view.a : view.b;
    (dir === 1 ? goToNextChunk : goToPreviousChunk)(editor);
    editor.focus();
  };

  let summary: React.ReactNode;
  if (!left || !right) summary = <span className="muted">Add JSON on both sides to see what changed.</span>;
  else if (!left.ok || !right.ok) summary = <span className="warn">Fix the invalid JSON to see what changed.</span>;
  else if (!changes || changes.length === 0)
    summary = <span className="ok">No differences{chunkCount > 0 ? " in values. Only formatting or key order differs." : "."}</span>;
  else {
    const c = { changed: 0, added: 0, removed: 0 };
    changes.forEach((ch) => c[ch.kind]++);
    summary = (
      <span>
        <b>
          {changes.length.toLocaleString()} difference{changes.length === 1 ? "" : "s"}
        </b>
        {(Object.keys(c) as (keyof typeof c)[])
          .filter((k) => c[k] > 0)
          .map((k) => (
            <span key={k} className={`kind ${k}`}>
              {" · "}
              {c[k].toLocaleString()} {k}
            </span>
          ))}
      </span>
    );
  }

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

      <div className="compare-body">
        <div className="compare-editors json-editor" ref={hostRef} />
        <SearchBar
          view={editors?.[active] ?? null}
          doc={compare[active].text}
          className={`floating ${active === "left" ? "on-left" : ""}`}
        />
      </div>
    </section>
  );
}
