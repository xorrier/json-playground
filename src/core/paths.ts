export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };

export type ValueType = "string" | "number" | "boolean" | "null" | "object" | "array";

export interface PathInfo {
  path: string;
  types: ValueType[];
  /** true when the path points to a nested object (it has children) */
  isParent: boolean;
}

export function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function typeOf(value: unknown): ValueType {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "object") return "object";
  return typeof value as ValueType;
}

export function splitPath(path: string): string[] {
  return path.split(".").filter((p) => p.length > 0);
}

/** Read a value by dot path, e.g. "user.address.city". Returns undefined if missing. */
export function getPath(item: unknown, path: string): unknown {
  let current: unknown = item;
  for (const part of splitPath(path)) {
    if (!isPlainObject(current) || !Object.hasOwn(current, part)) return undefined;
    current = current[part];
  }
  return current;
}

export function hasPath(item: unknown, path: string): boolean {
  let current: unknown = item;
  for (const part of splitPath(path)) {
    if (!isPlainObject(current) || !Object.hasOwn(current, part)) return false;
    current = current[part];
  }
  return true;
}

/** Collect every key path (objects are walked, arrays are treated as values). */
export function discoverPaths(items: unknown[]): PathInfo[] {
  const found = new Map<string, { types: Set<ValueType>; isParent: boolean }>();

  const walk = (value: unknown, prefix: string) => {
    if (!isPlainObject(value)) return;
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key;
      let entry = found.get(path);
      if (!entry) {
        entry = { types: new Set(), isParent: false };
        found.set(path, entry);
      }
      entry.types.add(typeOf(child));
      if (isPlainObject(child) && Object.keys(child).length > 0) {
        entry.isParent = true;
        walk(child, path);
      }
    }
  };

  for (const item of items) walk(item, "");

  return [...found.entries()].map(([path, e]) => ({
    path,
    types: [...e.types],
    isParent: e.isParent,
  }));
}

/** Keep only the given paths (nested structure is preserved). Non-objects are returned unchanged. */
export function pickPaths(item: Json, paths: string[]): Json {
  if (!isPlainObject(item)) return item;
  const result: JsonObject = {};
  for (const path of paths) {
    const parts = splitPath(path);
    if (parts.length === 0 || !hasPath(item, path)) continue;
    const value = getPath(item, path) as Json;
    let target = result;
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!isPlainObject(target[part])) target[part] = {};
      target = target[part] as JsonObject;
    }
    target[parts[parts.length - 1]] = structuredClone(value);
  }
  return result;
}

/** Remove the given paths. Only objects along the removed paths are copied. */
export function removePaths(item: Json, paths: string[]): Json {
  if (!isPlainObject(item)) return item;
  let result: JsonObject = item;
  for (const path of paths) {
    result = removeOne(result, splitPath(path));
  }
  return result;
}

function removeOne(obj: JsonObject, parts: string[]): JsonObject {
  if (parts.length === 0 || !Object.hasOwn(obj, parts[0])) return obj;
  const [head, ...rest] = parts;
  const copy: JsonObject = { ...obj };
  if (rest.length === 0) {
    delete copy[head];
  } else {
    const child = obj[head];
    if (!isPlainObject(child)) return obj;
    copy[head] = removeOne(child, rest);
  }
  return copy;
}
