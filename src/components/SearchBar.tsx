import { findNext, findPrevious, SearchQuery, setSearchQuery } from "@codemirror/search";
import type { EditorView } from "@codemirror/view";
import { useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "../state/store";
import { ChevronDownIcon, ChevronUpIcon, CloseIcon } from "./icons";

const LIMIT = 10000;

interface Props {
  /** The editor to search. */
  view: EditorView | null;
  /** Changes whenever the searched document changes, so the count stays in sync. */
  doc: string;
  className?: string;
}

interface Info {
  total: number;
  current: number;
}

/** A find box that floats over the editor. Ctrl+F opens it, Esc closes it. */
export function SearchBar({ view, doc, className = "" }: Props) {
  const open = useStore((s) => s.findOpen);
  const setOpen = useStore((s) => s.setFindOpen);
  const [text, setText] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [info, setInfo] = useState<Info>({ total: 0, current: 0 });
  const input = useRef<HTMLInputElement>(null);
  const jump = useRef(false);
  const viewRef = useRef(view);
  viewRef.current = view;
  const query = open ? text : "";

  const measure = useCallback(() => {
    if (!view || !query) return setInfo({ total: 0, current: 0 });
    const cursor = new SearchQuery({ search: query, caseSensitive: matchCase, literal: true }).getCursor(view.state);
    const sel = view.state.selection.main;
    let total = 0;
    let current = 0;
    for (let r = cursor.next(); !r.done; r = cursor.next()) {
      total++;
      if (r.value.from === sel.from && r.value.to === sel.to) current = total;
      if (total >= LIMIT) break;
    }
    setInfo({ total, current });
  }, [view, query, matchCase]);

  // Push the query into the editor; it highlights every match. Closing the box clears the highlights.
  useEffect(() => {
    if (!view) return;
    view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: query, caseSensitive: matchCase, literal: true })) });
    if (jump.current && query) {
      // Start from the current cursor so typing more characters keeps the same match selected.
      const from = view.state.selection.main.from;
      view.dispatch({ selection: { anchor: from } });
      findNext(view);
    }
    jump.current = false;
    measure();
  }, [view, query, matchCase, measure]);

  // Clear the highlights from an editor this box no longer searches.
  useEffect(
    () => () => {
      try {
        view?.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: "" })) });
      } catch {
        // The editor was already destroyed.
      }
    },
    [view],
  );

  // The editor applies new text after this component renders, so measure on the next tick.
  useEffect(() => {
    const t = setTimeout(measure, 0);
    return () => clearTimeout(t);
  }, [doc, measure]);

  useEffect(() => {
    if (open) {
      input.current?.focus();
      input.current?.select();
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
        // Capture phase: runs before CodeMirror's own search panel shortcut.
        e.preventDefault();
        e.stopPropagation();
        // Like most editors, search for the selected text.
        const v = viewRef.current;
        const sel = v?.state.selection.main;
        if (v && sel && !sel.empty && sel.to - sel.from < 200) {
          const picked = v.state.sliceDoc(sel.from, sel.to);
          if (!picked.includes("\n")) setText(picked);
        }
        setOpen(true);
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [setOpen]);

  useEffect(() => () => setOpen(false), [setOpen]);

  const go = (dir: 1 | -1) => {
    if (!view || !query || info.total === 0) return;
    (dir === 1 ? findNext : findPrevious)(view);
    measure();
  };

  const close = () => {
    setOpen(false);
    view?.focus();
  };

  if (!open) return null;

  const label = !text
    ? ""
    : info.total === 0
      ? "No results"
      : `${info.current ? `${info.current.toLocaleString()} of ` : ""}${info.total.toLocaleString()}${info.total >= LIMIT ? "+" : ""}${info.current ? "" : info.total === 1 ? " match" : " matches"}`;

  return (
    <div className={`search ${text && info.total === 0 ? "no-results" : ""} ${className}`} role="search">
      <input
        ref={input}
        value={text}
        placeholder="Find"
        aria-label="Find in JSON"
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
            e.preventDefault();
            close();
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
      <button className="icon" title="Close (Esc)" aria-label="Close find" onClick={close}>
        <CloseIcon />
      </button>
    </div>
  );
}
