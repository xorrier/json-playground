import { SAMPLE_DATA } from "./sample";
import { copyText, openJsonFile, saveJsonFile } from "./platform";
import { useStore } from "../state/store";

export async function openFile() {
  const { loadText, notify } = useStore.getState();
  try {
    const file = await openJsonFile();
    if (file) loadText(file.text, file.name);
  } catch (e) {
    notify(String(e), "error");
  }
}

export function loadSample() {
  useStore.getState().loadText(JSON.stringify(SAMPLE_DATA), "sample.json");
}

export async function copyResult() {
  const { current, notify } = useStore.getState();
  try {
    await copyText(JSON.stringify(current, null, 2));
    notify(`Copied ${current.length.toLocaleString()} items to clipboard`);
  } catch (e) {
    notify(`Copy failed: ${e}`, "error");
  }
}

export async function saveResult() {
  const { current, fileName, notify } = useStore.getState();
  const base = (fileName ?? "data.json").replace(/\.json$/i, "");
  try {
    const saved = await saveJsonFile(JSON.stringify(current, null, 2), `${base}-result.json`);
    if (saved) notify(`Saved ${saved}`);
  } catch (e) {
    notify(`Save failed: ${e}`, "error");
  }
}
