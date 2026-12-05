import { getPath, type Json } from "./paths";

export interface SortKey {
  path: string;
  dir: "asc" | "desc";
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

const TYPE_RANK: Record<string, number> = { number: 0, string: 1, boolean: 2, object: 3 };

function rank(value: unknown): number {
  return TYPE_RANK[typeof value] ?? 4;
}

/** Compare two present values. Missing values are handled by the caller. */
export function compareValues(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "string" && typeof b === "string") return collator.compare(a, b);
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  const r = rank(a) - rank(b);
  if (r !== 0) return r;
  return collator.compare(JSON.stringify(a), JSON.stringify(b));
}

function isMissing(value: unknown): boolean {
  return value === undefined || value === null;
}

/** Stable multi-key sort. Missing/null values always go last. Returns a new array. */
export function sortItems(items: Json[], keys: SortKey[]): Json[] {
  const active = keys.filter((k) => k.path);
  if (active.length === 0) return [...items];
  return [...items].sort((x, y) => {
    for (const key of active) {
      const a = getPath(x, key.path);
      const b = getPath(y, key.path);
      const aMissing = isMissing(a);
      const bMissing = isMissing(b);
      if (aMissing && bMissing) continue;
      if (aMissing) return 1;
      if (bMissing) return -1;
      const c = compareValues(a, b);
      if (c !== 0) return key.dir === "asc" ? c : -c;
    }
    return 0;
  });
}
