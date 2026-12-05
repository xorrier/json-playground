import { invoke } from "@tauri-apps/api/core";

/** True when running inside the Tauri desktop shell (false in a plain browser via `npm run dev`). */
export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface OpenedFile {
  name: string;
  text: string;
}

const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path;

export async function readFile(path: string): Promise<OpenedFile> {
  const text = await invoke<string>("read_text_file", { path });
  return { name: baseName(path), text };
}

export async function openJsonFile(): Promise<OpenedFile | null> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({
      multiple: false,
      directory: false,
      filters: [
        { name: "JSON", extensions: ["json"] },
        { name: "All files", extensions: ["*"] },
      ],
    });
    if (!path) return null;
    return readFile(path);
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = async () => {
      const file = input.files?.[0];
      resolve(file ? { name: file.name, text: await file.text() } : null);
    };
    input.click();
  });
}

/** Returns the saved file name, or null if the user cancelled. */
export async function saveJsonFile(text: string, suggestedName: string): Promise<string | null> {
  if (isTauri) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const path = await save({ defaultPath: suggestedName, filters: [{ name: "JSON", extensions: ["json"] }] });
    if (!path) return null;
    await invoke("write_text_file", { path, contents: text });
    return baseName(path);
  }
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = suggestedName;
  a.click();
  URL.revokeObjectURL(url);
  return suggestedName;
}

export async function copyText(text: string): Promise<void> {
  if (isTauri) {
    const { writeText } = await import("@tauri-apps/plugin-clipboard-manager");
    await writeText(text);
    return;
  }
  await navigator.clipboard.writeText(text);
}

export type DropEvent = { type: "hover" } | { type: "leave" } | { type: "drop"; file: OpenedFile };

/** Listen for files dragged onto the window. Returns an unsubscribe function. */
export function onFileDrop(handler: (e: DropEvent) => void): () => void {
  if (isTauri) {
    let unlisten: (() => void) | null = null;
    let disposed = false;
    import("@tauri-apps/api/webview").then(({ getCurrentWebview }) =>
      getCurrentWebview()
        .onDragDropEvent(async (event) => {
          const p = event.payload;
          if (p.type === "enter" || p.type === "over") handler({ type: "hover" });
          else if (p.type === "leave") handler({ type: "leave" });
          else if (p.type === "drop") {
            handler({ type: "leave" });
            if (p.paths[0]) {
              try {
                handler({ type: "drop", file: await readFile(p.paths[0]) });
              } catch (err) {
                console.error(err);
              }
            }
          }
        })
        .then((fn) => {
          if (disposed) fn();
          else unlisten = fn;
        }),
    );
    return () => {
      disposed = true;
      unlisten?.();
    };
  }

  const over = (e: DragEvent) => {
    if (!e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    handler({ type: "hover" });
  };
  const leave = (e: DragEvent) => {
    if (e.relatedTarget === null) handler({ type: "leave" });
  };
  const drop = async (e: DragEvent) => {
    const file = e.dataTransfer?.files[0];
    if (!file) return;
    e.preventDefault();
    handler({ type: "leave" });
    handler({ type: "drop", file: { name: file.name, text: await file.text() } });
  };
  window.addEventListener("dragover", over);
  window.addEventListener("dragleave", leave);
  window.addEventListener("drop", drop);
  return () => {
    window.removeEventListener("dragover", over);
    window.removeEventListener("dragleave", leave);
    window.removeEventListener("drop", drop);
  };
}
