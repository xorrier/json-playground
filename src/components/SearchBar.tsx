import { findNext, findPrevious, SearchQuery, setSearchQuery } from "@codemirror/search";
import type { EditorView } from "@codemirror/view";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDownIcon, ChevronUpIcon, CloseIcon } from "./icons";

const LIMIT = 10000;

interface Props {
  /** The editor that is currently visible. */
  view: EditorView | null;
  /** Changes whenever the visible document changes, so the count stays in sync. */
  doc: string;
}

interface Info {
  total: number;
  current: number;
}

export function SearchBar({ view, doc }: Props) {
  const [text, setText] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [info, setInfo] = useState<Info>({ total: 0, current: 0 });
  const input = useRef<HTMLInputElement>(null);
  const jump = useRef(false);

  const measure = useCallback(() => {
    if (!view || !text) return setInfo({ total: 0, current: 0 });
    const cursor = new SearchQuery({ search: text, caseSensitive: matchCase, literal: true }).getCursor(view.state);
    const sel = view.state.selection.main;
    let total = 0;
    let current = 0;
    for (let r = cursor.next(); !r.done; r = cursor.next()) {
      total++;
      if (r.value.from === sel.from && r.value.to === sel.to) current = total;
      if (total >= LIMIT) break;
    }
    setInfo({ total, current });
  }, [view, text, matchCase]);

  // Push the query into the visible editor; it highlights every match.
  useEffect(() => {
    if (!view) return;
    view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: text, caseSensitive: matchCase, literal: true })) });
    if (jump.current && text) {
      // Start from the current cursor so typing more characters keeps the same match selected.
      const from = view.state.selection.main.from;
      view.dispatch({ selection: { anchor: from } });
      findNext(view);
    }
    jump.current = false;
    measure();
  }, [view, text, matchCase, measure]);

  // The editor applies new text after this component renders, so measure on the next tick.
  useEffect(() => {
    const t = setTimeout(measure, 0);
    return () => clearTimeout(t);
  }, [doc, measure]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
        // Capture phase: runs before CodeMirror's own search panel shortcut.
        e.preventDefault();
        e.stopPropagation();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const go = (dir: 1 | -1) => {
    if (!view || !text || info.total === 0) return;
    (dir === 1 ? findNext : findPrevious)(view);
    measure();
  };

  const clear = () => {
    setText("");
    input.current?.focus();
  };

  const label = !text
    ? ""
    : info.total === 0
      ? "No results"
      : `${info.current ? `${info.current.toLocaleString()} of ` : ""}${info.total.toLocaleString()}${info.total >= LIMIT ? "+" : ""}${info.current ? "" : info.total === 1 ? " match" : " matches"}`;

  return (
    <div className={`search ${text && info.total === 0 ? "no-results" : ""}`}>
      <input
        ref={input}
        value={text}
        placeholder="Search JSON (Ctrl+F)"
        spellCheck={false}
        onChange={(e) => {
          jump.current = true;
          setText(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            go(e.shiftKey ? -1 : 1);
          } else if (e.key === "Escape") {
            setText("");
            view?.focus();
          }
        }}
      />
      <span className="search-count">{label}</span>
      <button
        className={`icon toggle ${matchCase ? "on" : ""}`}
        title="Match case"
        aria-pressed={matchCase}
        onClick={() => setMatchCase((m) => !m)}
      >
        Aa
      </button>
      <button className="icon" title="Previous match (Shift+Enter)" aria-label="Previous match" disabled={info.total === 0} onClick={() => go(-1)}>
        <ChevronUpIcon />
      </button>
      <button className="icon" title="Next match (Enter)" aria-label="Next match" disabled={info.total === 0} onClick={() => go(1)}>
        <ChevronDownIcon />
      </button>
      {text && (
        <button className="icon" title="Clear search (Esc)" aria-label="Clear search" onClick={clear}>
          <CloseIcon />
        </button>
      )}
    </div>
  );
}
