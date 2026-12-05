import { useEffect, useState } from "react";
import "./App.css";
import { JsonViewer } from "./components/JsonViewer";
import { Sidebar } from "./components/Sidebar";
import { Toolbar } from "./components/Toolbar";
import { copyResult, openFile, saveResult } from "./lib/actions";
import { onFileDrop } from "./lib/platform";
import { useStore } from "./state/store";

const isTyping = (el: Element | null) =>
  !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || !!el.closest(".cm-editor"));

export default function App() {
  const theme = useStore((s) => s.theme);
  const toast = useStore((s) => s.toast);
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
        else useStore.getState().loadText(e.file.text, e.file.name);
      }),
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const { original, undo, reset, formatSource } = useStore.getState();
      if (e.shiftKey && e.altKey && key === "f") {
        e.preventDefault();
        formatSource();
        return;
      }
      if (!e.ctrlKey && !e.metaKey) return;
      if (key === "o") {
        e.preventDefault();
        openFile();
      } else if (key === "r") {
        // Also blocks the webview's reload shortcut, which would wipe the data.
        e.preventDefault();
        if (original) reset();
      } else if (!original) {
        return;
      } else if (key === "s") {
        e.preventDefault();
        saveResult();
      } else if (key === "c" && e.shiftKey) {
        e.preventDefault();
        copyResult();
      } else if (key === "z" && !e.shiftKey && !isTyping(document.activeElement)) {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="app">
      <Toolbar />
      <main className="workspace">
        <Sidebar />
        <JsonViewer />
      </main>
      {dragging && (
        <div className="drop-overlay">
          <div className="drop-box">Drop your .json file to open it</div>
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
