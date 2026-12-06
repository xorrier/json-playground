import { SAMPLE_DATA } from "./sample";
import { copyText, openJsonFile, saveJsonFile } from "./platform";
import { useStore, type Side } from "../state/store";

export async function openFile() {
  const { loadText, notify } = useStore.getState();
  try {
    const file = await openJsonFile();
    if (file) loadText(file.text, file.name);
  } catch (e) {
    notify(String(e), "error");
  }
}

export async function openCompareFile(side: Side) {
  const { setCompareText, notify } = useStore.getState();
  try {
    const file = await openJsonFile();
    if (file) setCompareText(side, prettyIfValid(file.text), file.name);
  } catch (e) {
    notify(String(e), "error");
  }
}

export function prettyIfValid(text: string) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

export function loadSample() {
  useStore.getState().loadText(JSON.stringify(SAMPLE_DATA), "sample.json");
}

/** What Copy and Save export: the list result, or the document itself when it isn't a list. */
function exportText(): { text: string; label: string } | null {
  const { original, current, doc, sourceText } = useStore.getState();
  if (original) return { text: JSON.stringify(current, null, 2), label: `${current.length.toLocaleString()} items` };
  if (doc !== undefined) return { text: sourceText, label: "JSON" };
  return null;
}

export async function copyResult() {
  const { notify } = useStore.getState();
  const out = exportText();
  if (!out) return;
  try {
    await copyText(out.text);
    notify(`Copied ${out.label} to clipboard`);
  } catch (e) {
    notify(`Copy failed: ${e}`, "error");
  }
}

export async function saveResult() {
  const { fileName, original, notify } = useStore.getState();
  const out = exportText();
  if (!out) return;
  const base = (fileName ?? "data.json").replace(/\.json$/i, "");
  try {
    const saved = await saveJsonFile(out.text, original ? `${base}-result.json` : `${base}.json`);
    if (saved) notify(`Saved ${saved}`);
  } catch (e) {
    notify(`Save failed: ${e}`, "error");
  }
}
