import { create } from "zustand";
import { findArrays, parseJson, type ArrayCandidate } from "../core/parse";
import { getPath, isPlainObject, type Json } from "../core/paths";
import { applySteps, type Step } from "../core/steps";

export interface LoadError {
  message: string;
  line?: number;
  column?: number;
}

export interface PendingChoice {
  value: Json;
  candidates: ArrayCandidate[];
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
  /** When the source is an object: dot path of the chosen array, "" for "whole object as one item". */
  arraySource: string | null;
  steps: Step[];
  current: Json[];
  view: View;
  theme: "dark" | "light";
  sidebarOpen: boolean;
  mode: Mode;
  compare: Record<Side, CompareSide>;
  error: LoadError | null;
  pending: PendingChoice | null;
  toast: { id: number; text: string; kind: "info" | "error" } | null;

  editSource: (text: string) => void;
  loadText: (text: string, fileName: string | null) => void;
  formatSource: () => void;
  /** Work on an array inside an object document; null goes back to the whole document. */
  chooseArray: (path: string | null) => void;
  addStep: (step: Step) => void;
  removeStep: (index: number) => void;
  replaceStep: (index: number, step: Step) => void;
  undo: () => void;
  reset: () => void;
  setView: (view: View) => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  setMode: (mode: Mode) => void;
  setCompareText: (side: Side, text: string, name?: string | null) => void;
  notify: (text: string, kind?: "info" | "error") => void;
}

const stored = (key: string) => (typeof localStorage !== "undefined" ? localStorage.getItem(key) : null);
const savedTheme = stored("theme") === "light" ? "light" : "dark";

let parseTimer: ReturnType<typeof setTimeout> | undefined;

export const useStore = create<State>((set, get) => {
  const setData = (original: Json[]) =>
    set({ original, current: applySteps(original, get().steps), error: null, pending: null });

  /** Parse sourceText and update original/current. Steps are kept. */
  const parseSource = () => {
    clearTimeout(parseTimer);
    const { sourceText, arraySource } = get();
    if (sourceText.trim() === "") {
      set({ doc: undefined, original: null, current: [], error: null, pending: null });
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
    if (arraySource !== null) {
      const inner = getPath(value, arraySource);
      if (Array.isArray(inner)) return setData(inner as Json[]);
    }
    // A plain JSON document: edited as text, no list operations.
    set({ original: null, current: [], error: null, pending: { value, candidates: findArrays(value) } });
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
    arraySource: null,
    steps: [],
    current: [],
    view: "result",
    theme: savedTheme,
    sidebarOpen: stored("sidebar") !== "closed",
    mode: "edit",
    compare: { left: { text: "", name: null }, right: { text: "", name: null } },
    error: null,
    pending: null,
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
      set({ sourceText: pretty, fileName, modified: false, arraySource: null, steps: [], view: "result" });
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

    chooseArray: (path) => {
      set({ arraySource: path });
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
        set({ compare: { ...compare, left: { text: sourceText, name: get().fileName } } });
      }
      set({ mode });
    },

    setCompareText: (side, text, name) =>
      set((s) => ({ compare: { ...s.compare, [side]: { text, name: name === undefined ? s.compare[side].name : name } } })),

    notify: (text, kind = "info") => set({ toast: { id: Date.now(), text, kind } }),
  };
});

/** List operations (filter, fields, sort) apply only to arrays that contain objects. */
export const selectHasOps = (s: { original: Json[] | null }) => !!s.original && s.original.some(isPlainObject);
