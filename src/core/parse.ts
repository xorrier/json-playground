import { isPlainObject, type Json } from "./paths";

export type ParseResult =
  | { ok: true; value: Json }
  | { ok: false; error: string; line?: number; column?: number };

export function parseJson(text: string): ParseResult {
  if (text.trim() === "") return { ok: false, error: "Nothing to load. Paste some JSON first." };
  try {
    return { ok: true, value: JSON.parse(text) as Json };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const lineCol = /line (\d+) column (\d+)/i.exec(message);
    if (lineCol) {
      return { ok: false, error: message, line: Number(lineCol[1]), column: Number(lineCol[2]) };
    }
    const pos = /position (\d+)/i.exec(message);
    if (pos) {
      const lines = text.slice(0, Number(pos[1])).split("\n");
      return { ok: false, error: message, line: lines.length, column: lines[lines.length - 1].length + 1 };
    }
    return { ok: false, error: message };
  }
}

export interface ArrayCandidate {
  /** dot path to the array; "" means the root itself */
  path: string;
  length: number;
}

/** Find arrays inside a JSON object (e.g. API responses like { data: [...] }). */
export function findArrays(value: Json, maxDepth = 4): ArrayCandidate[] {
  const out: ArrayCandidate[] = [];
  const walk = (v: Json, prefix: string, depth: number) => {
    if (Array.isArray(v)) {
      out.push({ path: prefix, length: v.length });
      return;
    }
    if (!isPlainObject(v) || depth > maxDepth) return;
    for (const [key, child] of Object.entries(v)) {
      walk(child, prefix ? `${prefix}.${key}` : key, depth + 1);
    }
  };
  walk(value, "", 0);
  return out;
}
