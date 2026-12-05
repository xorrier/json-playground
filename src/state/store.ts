import { create } from "zustand";
import { findArrays, parseJson, type ArrayCandidate } from "../core/parse";
import { getPath, type Json } from "../core/paths";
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

interface State {
  /** Raw editor text. This is the source of truth for the data. */
  sourceText: string;
  fileName: string | null;
  modified: boolean;
  /** Last successfully parsed array. Kept while the text is temporarily invalid. */
  original: Json[] | null;
  /** When the source is an object: dot path of the chosen array, "" for "whole object as one item". */
  arraySource: string | null;
  steps: Step[];
  current: Json[];
  view: View;
  theme: "dark" | "light";
  error: LoadError | null;
  pending: PendingChoice | null;
  toast: { id: number; text: string; kind: "info" | "error" } | null;

  editSource: (text: string) => void;
  loadText: (text: string, fileName: string | null) => void;
  formatSource: () => void;
  chooseArray: (path: string) => void;
  addStep: (step: Step) => void;
  removeStep: (index: number) => void;
  replaceStep: (index: number, step: Step) => void;
  undo: () => void;
  reset: () => void;
  setView: (view: View) => void;
  toggleTheme: () => void;
  notify: (text: string, kind?: "info" | "error") => void;
}

const savedTheme = (typeof localStorage !== "undefined" && localStorage.getItem("theme")) === "light" ? "light" : "dark";

let parseTimer: ReturnType<typeof setTimeout> | undefined;

export const useStore = create<State>((set, get) => {
  const setData = (original: Json[]) =>
    set({ original, current: applySteps(original, get().steps), error: null, pending: null });

  /** Parse sourceText and update original/current. Steps are kept. */
  const parseSource = () => {
    clearTimeout(parseTimer);
    const { sourceText, arraySource } = get();
    if (sourceText.trim() === "") {
      set({ original: null, current: [], error: null, pending: null });
      return;
    }
    const parsed = parseJson(sourceText);
    if (!parsed.ok) {
      set({ error: { message: parsed.error, line: parsed.line, column: parsed.column } });
      return;
    }
    const value = parsed.value;
    if (Array.isArray(value)) return setData(value);
    if (arraySource === "") return setData([value]);
    if (arraySource !== null) {
      const inner = getPath(value, arraySource);
      if (Array.isArray(inner)) return setData(inner as Json[]);
    }
    set({ error: null, pending: { value, candidates: findArrays(value) } });
  };

  const setSteps = (steps: Step[]) => {
    const { original } = get();
    set({ steps, current: original ? applySteps(original, steps) : [] });
  };

  return {
    sourceText: "",
    fileName: null,
    modified: false,
    original: null,
    arraySource: null,
    steps: [],
    current: [],
    view: "result",
    theme: savedTheme,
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

    notify: (text, kind = "info") => set({ toast: { id: Date.now(), text, kind } }),
  };
});
