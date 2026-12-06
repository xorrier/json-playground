import { isPlainObject, type Json } from "./paths";

export interface JsonChange {
  /** Readable path such as `users[2].address.city`; "" is the root. */
  path: string;
  kind: "added" | "removed" | "changed";
  before?: Json;
  after?: Json;
}

const keyPath = (parent: string, key: string) =>
  /^[A-Za-z_$][\w$]*$/.test(key) ? (parent ? `${parent}.${key}` : key) : `${parent}[${JSON.stringify(key)}]`;

export function deepEqual(a: Json, b: Json): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  if (isPlainObject(a)) {
    if (!isPlainObject(b)) return false;
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => k in b && deepEqual(a[k], b[k]));
  }
  return false;
}

/** Structural differences between two JSON values. Object key order is ignored; arrays compare by index. */
export function diffJson(before: Json, after: Json, limit = 5000): JsonChange[] {
  const out: JsonChange[] = [];
  const walk = (a: Json, b: Json, path: string) => {
    if (out.length >= limit) return;
    if (isPlainObject(a) && isPlainObject(b)) {
      for (const key of Object.keys(a)) {
        const p = keyPath(path, key);
        if (!(key in b)) out.push({ path: p, kind: "removed", before: a[key] });
        else walk(a[key], b[key], p);
      }
      for (const key of Object.keys(b)) {
        if (!(key in a)) out.push({ path: keyPath(path, key), kind: "added", after: b[key] });
      }
      return;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const p = `${path}[${i}]`;
        if (i >= b.length) out.push({ path: p, kind: "removed", before: a[i] });
        else if (i >= a.length) out.push({ path: p, kind: "added", after: b[i] });
        else walk(a[i], b[i], p);
      }
      return;
    }
    if (!deepEqual(a, b)) out.push({ path, kind: "changed", before: a, after: b });
  };
  walk(before, after, "");
  return out.slice(0, limit);
}

/** Copy of a value with object keys sorted, so two documents line up when compared as text. */
export function sortKeysDeep(value: Json): Json {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (isPlainObject(value)) {
    const out: Record<string, Json> = {};
    for (const key of Object.keys(value).sort()) out[key] = sortKeysDeep(value[key]);
    return out;
  }
  return value;
}

/** Pretty-printed with object keys in A–Z order, so two documents line up in a text diff. Invalid JSON is returned as is. */
export function canonicalJson(text: string): string {
  try {
    return JSON.stringify(sortKeysDeep(JSON.parse(text) as Json), null, 2);
  } catch {
    return text;
  }
}
