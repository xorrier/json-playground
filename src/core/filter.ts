import { getPath, hasPath, isPlainObject, type Json } from "./paths";

export type Operator =
  | "eq"
  | "neq"
  | "contains"
  | "not_contains"
  | "starts"
  | "ends"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "empty"
  | "not_empty"
  | "exists"
  | "not_exists";

export interface Condition {
  path: string;
  op: Operator;
  value: string;
}

export interface FilterGroup {
  match: "all" | "any";
  conditions: Condition[];
}

export const OPERATORS: { op: Operator; label: string; symbol: string; needsValue: boolean }[] = [
  { op: "eq", label: "equals", symbol: "=", needsValue: true },
  { op: "neq", label: "not equals", symbol: "≠", needsValue: true },
  { op: "contains", label: "contains", symbol: "contains", needsValue: true },
  { op: "not_contains", label: "does not contain", symbol: "does not contain", needsValue: true },
  { op: "starts", label: "starts with", symbol: "starts with", needsValue: true },
  { op: "ends", label: "ends with", symbol: "ends with", needsValue: true },
  { op: "gt", label: "greater than", symbol: ">", needsValue: true },
  { op: "gte", label: "greater or equal", symbol: "≥", needsValue: true },
  { op: "lt", label: "less than", symbol: "<", needsValue: true },
  { op: "lte", label: "less or equal", symbol: "≤", needsValue: true },
  { op: "empty", label: "is empty", symbol: "is empty", needsValue: false },
  { op: "not_empty", label: "is not empty", symbol: "is not empty", needsValue: false },
  { op: "exists", label: "exists", symbol: "exists", needsValue: false },
  { op: "not_exists", label: "does not exist", symbol: "does not exist", needsValue: false },
];

export function operatorNeedsValue(op: Operator): boolean {
  return OPERATORS.find((o) => o.op === op)?.needsValue ?? true;
}

function isEmpty(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  if (isPlainObject(value)) return Object.keys(value).length === 0;
  return false;
}

function toText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === undefined) return "";
  return JSON.stringify(value);
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Forgiving equality: "30" equals 30, "true" equals true, text is case-insensitive, arrays match any element. */
function looselyEquals(actual: unknown, input: string): boolean {
  const raw = input.trim();
  if (actual === undefined) return false;
  if (actual === null) return raw.toLowerCase() === "null";
  if (typeof actual === "boolean") return raw.toLowerCase() === String(actual);
  if (typeof actual === "number") {
    const n = asNumber(raw);
    return n !== null && n === actual;
  }
  if (typeof actual === "string") return actual.toLowerCase() === input.toLowerCase();
  if (Array.isArray(actual)) return actual.some((el) => looselyEquals(el, input));
  return toText(actual).toLowerCase() === raw.toLowerCase();
}

function textMatch(actual: unknown, input: string, fn: (a: string, b: string) => boolean): boolean {
  if (actual === undefined) return false;
  if (Array.isArray(actual)) return actual.some((el) => textMatch(el, input, fn));
  return fn(toText(actual).toLowerCase(), input.toLowerCase());
}

function compare(actual: unknown, input: string): number | null {
  if (actual === undefined || actual === null) return null;
  const a = asNumber(actual);
  const b = asNumber(input);
  if (a !== null && b !== null) return a - b;
  if (typeof actual === "string") {
    return actual.localeCompare(input, undefined, { numeric: true, sensitivity: "base" });
  }
  return null;
}

export function matchesCondition(item: Json, cond: Condition): boolean {
  if (!cond.path) return true;
  const actual = getPath(item, cond.path);
  switch (cond.op) {
    case "eq":
      return looselyEquals(actual, cond.value);
    case "neq":
      return !looselyEquals(actual, cond.value);
    case "contains":
      return textMatch(actual, cond.value, (a, b) => a.includes(b));
    case "not_contains":
      return !textMatch(actual, cond.value, (a, b) => a.includes(b));
    case "starts":
      return textMatch(actual, cond.value, (a, b) => a.startsWith(b));
    case "ends":
      return textMatch(actual, cond.value, (a, b) => a.endsWith(b));
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      const c = compare(actual, cond.value);
      if (c === null) return false;
      if (cond.op === "gt") return c > 0;
      if (cond.op === "gte") return c >= 0;
      if (cond.op === "lt") return c < 0;
      return c <= 0;
    }
    case "empty":
      return isEmpty(actual);
    case "not_empty":
      return !isEmpty(actual);
    case "exists":
      return hasPath(item, cond.path);
    case "not_exists":
      return !hasPath(item, cond.path);
  }
}

export function matchesGroup(item: Json, group: FilterGroup): boolean {
  const active = group.conditions.filter((c) => c.path);
  if (active.length === 0) return true;
  return group.match === "all"
    ? active.every((c) => matchesCondition(item, c))
    : active.some((c) => matchesCondition(item, c));
}

export function filterItems(items: Json[], group: FilterGroup): Json[] {
  return items.filter((item) => matchesGroup(item, group));
}

export function describeCondition(c: Condition): string {
  const meta = OPERATORS.find((o) => o.op === c.op);
  const symbol = meta?.symbol ?? c.op;
  return meta?.needsValue ? `${c.path} ${symbol} "${c.value}"` : `${c.path} ${symbol}`;
}
