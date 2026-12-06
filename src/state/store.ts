import { create } from "zustand";
import { canonicalJson } from "../core/diff";
import { parseJson } from "../core/parse";
import { isPlainObject, type Json } from "../core/paths";
import { applySteps, type Step } from "../core/steps";

export interface LoadError {
  message: string;
  line?: number;
  column?: number;
}

export type View = "result" | "original";
export type Mode = "edit" | "compare";
export type Side = "left" | "right";

export interface CompareSide {
  text: string;
  name: string | null;
}

interface State {
  /** Raw editor text. This is the source of truth for the data. */
  sourceText: string;
  fileName: string | null;
  modified: boolean;
  /** Last successfully parsed value of the whole document. */
  doc: Json | undefined;
  /** Last successfully parsed array. Kept while the text is temporarily invalid. Null for plain JSON documents. */
  original: Json[] | null;
  steps: Step[];
  current: Json[];
  view: View;
  theme: "dark" | "light";
  sidebarOpen: boolean;
  mode: Mode;
  compare: Record<Side, CompareSide>;
  error: LoadError | null;
  /** The find box over the editor. */
  findOpen: boolean;
  toast: { id: number; text: string; kind: "info" | "error" } | null;

  editSource: (text: string) => void;
  loadText: (text: string, fileName: string | null) => void;
  formatSource: () => void;
  addStep: (step: Step) => void;
  removeStep: (index: number) => void;
  replaceStep: (index: number, step: Step) => void;
  undo: () => void;
  reset: () => void;
  setView: (view: View) => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  setMode: (mode: Mode) => void;
  /** Load text into a compare side. Valid JSON is formatted with sorted keys so only real changes show. */
  setCompareText: (side: Side, text: string, name?: string | null) => void;
  /** Text typed in a compare editor, kept as is. */
  typeCompareText: (side: Side, text: string) => void;
  setFindOpen: (open: boolean) => void;
  notify: (text: string, kind?: "info" | "error") => void;
}

const stored = (key: string) => (typeof localStorage !== "undefined" ? localStorage.getItem(key) : null);
const savedTheme = stored("theme") === "light" ? "light" : "dark";

let parseTimer: ReturnType<typeof setTimeout> | undefined;

export const useStore = create<State>((set, get) => {
  const setData = (original: Json[]) =>
    set({ original, current: applySteps(original, get().steps), error: null });

  /** Parse sourceText and update original/current. Steps are kept. */
  const parseSource = () => {
    clearTimeout(parseTimer);
    const { sourceText } = get();
    if (sourceText.trim() === "") {
      set({ doc: undefined, original: null, current: [], error: null });
      return;
    }
    const parsed = parseJson(sourceText);
    if (!parsed.ok) {
      set({ error: { message: parsed.error, line: parsed.line, column: parsed.column } });
      return;
    }
    const value = parsed.value;
    set({ doc: value });
    if (Array.isArray(value)) return setData(value);
    // A plain JSON document: edited as text, no list operations.
    set({ original: null, current: [], error: null });
  };

  const setSteps = (steps: Step[]) => {
    const { original } = get();
    set({ steps, current: original ? applySteps(original, steps) : [] });
  };

  return {
    sourceText: "",
    fileName: null,
    modified: false,
    doc: undefined,
    original: null,
    steps: [],
    current: [],
    view: "result",
    theme: savedTheme,
    sidebarOpen: stored("sidebar") !== "closed",
    mode: "edit",
    compare: { left: { text: "", name: null }, right: { text: "", name: null } },
    error: null,
    findOpen: false,
    toast: null,

    editSource: (text) => {
      set({ sourceText: text, modified: true });
      clearTimeout(parseTimer);
      parseTimer = setTimeout(parseSource, 300);
    },

    // A new file or sample starts fresh: steps from other data rarely make sense.
    loadText: (text, fileName) => {
      const parsed = parseJson(text);
      const pretty = parsed.ok ? JSON.stringify(parsed.value, null, 2) : text;
      set({ sourceText: pretty, fileName, modified: false, steps: [], view: "result" });
      parseSource();
    },

    formatSource: () => {
      const parsed = parseJson(get().sourceText);
      if (!parsed.ok) {
        get().notify("Fix the JSON error before formatting", "error");
        return;
      }
      set({ sourceText: JSON.stringify(parsed.value, null, 2), modified: true });
      parseSource();
    },

    addStep: (step) => {
      if (!get().original) return;
      setSteps([...get().steps, step]);
      set({ view: "result" });
    },

    removeStep: (index) => setSteps(get().steps.filter((_, i) => i !== index)),

    replaceStep: (index, step) => {
      setSteps(get().steps.map((s, i) => (i === index ? step : s)));
      set({ view: "result" });
    },

    undo: () => {
      const { steps, removeStep } = get();
      if (steps.length > 0) removeStep(steps.length - 1);
    },

    reset: () => {
      setSteps([]);
      set({ view: "result" });
    },

    setView: (view) => set({ view }),

    toggleTheme: () => {
      const theme = get().theme === "dark" ? "light" : "dark";
      localStorage.setItem("theme", theme);
      set({ theme });
    },

    toggleSidebar: () => {
      const sidebarOpen = !get().sidebarOpen;
      localStorage.setItem("sidebar", sidebarOpen ? "open" : "closed");
      set({ sidebarOpen });
    },

    setMode: (mode) => {
      const { compare, sourceText } = get();
      // Start a comparison from the document being edited.
      if (mode === "compare" && !compare.left.text && !compare.right.text && sourceText.trim()) {
        set({ compare: { ...compare, left: { text: canonicalJson(sourceText), name: get().fileName } } });
      }
      set({ mode });
    },

    setCompareText: (side, text, name) =>
      set((s) => ({
        compare: { ...s.compare, [side]: { text: canonicalJson(text), name: name === undefined ? s.compare[side].name : name } },
      })),

    typeCompareText: (side, text) => set((s) => ({ compare: { ...s.compare, [side]: { ...s.compare[side], text } } })),

    setFindOpen: (findOpen) => set({ findOpen }),

    notify: (text, kind = "info") => set({ toast: { id: Date.now(), text, kind } }),
  };
});

/** List operations (filter, fields, sort) apply only to arrays that contain objects. */
export const selectHasOps = (s: { original: Json[] | null }) => !!s.original && s.original.some(isPlainObject);
