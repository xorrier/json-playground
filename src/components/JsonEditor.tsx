import { json, jsonParseLinter } from "@codemirror/lang-json";
import { linter, type Diagnostic } from "@codemirror/lint";
import { search } from "@codemirror/search";
import { EditorView } from "@codemirror/view";
import { vscodeDarkInit, vscodeLightInit } from "@uiw/codemirror-theme-vscode";
import CodeMirror, { ExternalChange } from "@uiw/react-codemirror";
import { useEffect, useRef, useState } from "react";
import { useStore } from "../state/store";
import { searchHighlight } from "../lib/searchHighlight";

// Editor surfaces come from the app's CSS variables so the editor and the app chrome share one palette.
const settings = {
  background: "var(--editor-bg)",
  gutterBackground: "var(--editor-bg)",
  gutterForeground: "var(--gutter)",
  gutterActiveForeground: "var(--text)",
  lineHighlight: "var(--line-highlight)",
  selection: "var(--selection)",
  selectionMatch: "var(--selection)",
  caret: "var(--text)",
  fontFamily: "var(--mono)",
};
const darkTheme = vscodeDarkInit({ settings });
const lightTheme = vscodeLightInit({ settings });
export const editorTheme = (theme: "dark" | "light") => (theme === "dark" ? darkTheme : lightTheme);

const layout = EditorView.theme({
  "&": { height: "100%", fontSize: "13px" },
  "&.cm-focused": { outline: "none" },
  ".cm-gutters": { borderRight: "none" },
});

const parseLinter = jsonParseLinter();
export const lintJson = linter((view): Diagnostic[] => (view.state.doc.length === 0 ? [] : parseLinter(view)), { delay: 300 });

// search() holds the query set by the app's search bar; searchHighlight draws its matches.
const editableExtensions = [json(), layout, search(), searchHighlight, lintJson];
const readOnlyExtensions = [json(), layout, search(), searchHighlight];

interface Props {
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  placeholder?: string;
  onView?: (view: EditorView) => void;
}

export function JsonEditor({ value, onChange, readOnly = false, placeholder, onView }: Props) {
  const theme = useStore((s) => s.theme);
  const viewRef = useRef<EditorView | null>(null);
  // The library only gets the first value. Its own syncing defers outside changes while the user types
  // and can apply them late, over newer typing, so later changes are pushed in here instead.
  const [initialValue] = useState(value);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const doc = view.state.doc.toString();
    if (doc !== value) {
      view.dispatch({ changes: { from: 0, to: doc.length, insert: value }, annotations: ExternalChange.of(true) });
    }
  }, [value]);

  return (
    <CodeMirror
      className="json-editor"
      value={initialValue}
      height="100%"
      theme={editorTheme(theme)}
      extensions={readOnly ? readOnlyExtensions : editableExtensions}
      readOnly={readOnly}
      onChange={onChange}
      placeholder={placeholder}
      onCreateEditor={(view) => {
        viewRef.current = view;
        onView?.(view);
      }}
      basicSetup={{
        foldGutter: true,
        highlightActiveLine: !readOnly,
        highlightSelectionMatches: false,
        autocompletion: false,
      }}
    />
  );
}
