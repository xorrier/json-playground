import { useEffect, useState } from "react";
import "./App.css";
import { CompareView } from "./components/CompareView";
import { JsonViewer } from "./components/JsonViewer";
import { Sidebar } from "./components/Sidebar";
import { Toolbar } from "./components/Toolbar";
import { copyResult, openFile, prettyIfValid, saveResult } from "./lib/actions";
import { onFileDrop } from "./lib/platform";
import { selectHasOps, useStore } from "./state/store";

const isTyping = (el: Element | null) =>
  !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || !!el.closest(".cm-editor"));

/** In Compare mode a dropped file fills the first empty side, otherwise the right one. */
const dropTarget = () => (useStore.getState().compare.left.text.trim() ? "right" : "left");

export default function App() {
  const theme = useStore((s) => s.theme);
  const toast = useStore((s) => s.toast);
  const mode = useStore((s) => s.mode);
  const hasOps = useStore(selectHasOps);
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const [dragging, setDragging] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    setToastVisible(true);
    const t = setTimeout(() => setToastVisible(false), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(
    () =>
      onFileDrop((e) => {
        if (e.type === "hover") setDragging(true);
        else if (e.type === "leave") setDragging(false);
        else {
          const { mode, loadText, setCompareText } = useStore.getState();
          if (mode === "compare") setCompareText(dropTarget(), prettyIfValid(e.file.text), e.file.name);
          else loadText(e.file.text, e.file.name);
        }
      }),
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const { original, doc, mode, undo, reset, formatSource, toggleSidebar } = useStore.getState();
      if (mode !== "edit") return;
      if (e.shiftKey && e.altKey && key === "f") {
        e.preventDefault();
        formatSource();
        return;
      }
      if (!e.ctrlKey && !e.metaKey) return;
      if (key === "o") {
        e.preventDefault();
        openFile();
      } else if (key === "b") {
        e.preventDefault();
        if (selectHasOps(useStore.getState())) toggleSidebar();
      } else if (key === "r") {
        // Also blocks the webview's reload shortcut, which would wipe the data.
        e.preventDefault();
        if (original) reset();
      } else if (doc === undefined) {
        return;
      } else if (key === "s") {
        e.preventDefault();
        saveResult();
      } else if (key === "c" && e.shiftKey) {
        e.preventDefault();
        copyResult();
      } else if (key === "z" && !e.shiftKey && original && !isTyping(document.activeElement)) {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const showSidebar = mode === "edit" && hasOps && sidebarOpen;

  return (
    <div className="app">
      <Toolbar />
      {mode === "compare" ? (
        <main className="workspace single">
          <CompareView />
        </main>
      ) : (
        <main className={`workspace ${showSidebar ? "" : "single"}`}>
          {showSidebar && <Sidebar />}
          <JsonViewer />
        </main>
      )}
      {dragging && (
        <div className="drop-overlay">
          <div className="drop-box">
            {mode === "compare" ? `Drop to compare (${dropTarget() === "left" ? "Before" : "After"})` : "Drop your .json file to open it"}
          </div>
        </div>
      )}
      {toast && (
        <div key={toast.id} className={`toast ${toast.kind} ${toastVisible ? "show" : ""}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
