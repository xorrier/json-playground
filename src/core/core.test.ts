import { describe, expect, it } from "vitest";
import { filterItems, type FilterGroup } from "./filter";
import { discoverPaths, pickPaths, removePaths, type Json } from "./paths";
import { findArrays, parseJson } from "./parse";
import { sortItems } from "./sort";
import { applySteps, describeStep, type Step } from "./steps";

const people: Json[] = [
  { id: 1, name: "Asha", age: 31, active: true, tags: ["admin", "dev"], address: { city: "Pune", zip: "411001" } },
  { id: 2, name: "bob", age: 25, active: false, tags: [], address: { city: "Delhi" } },
  { id: 3, name: "Chen", age: null, active: true, address: { city: "pune", zip: "411002" } },
  { id: 4, name: "dev10", age: 40, active: true, tags: ["dev"] },
];

const ids = (items: Json[]) => items.map((i) => (i as { id: number }).id);
const where = (group: FilterGroup) => ids(filterItems(people, group));

describe("paths", () => {
  it("discovers nested paths and marks parents", () => {
    const paths = discoverPaths(people);
    expect(paths.map((p) => p.path)).toEqual([
      "id", "name", "age", "active", "tags", "address", "address.city", "address.zip",
    ]);
    expect(paths.find((p) => p.path === "address")?.isParent).toBe(true);
    expect(paths.find((p) => p.path === "age")?.types).toEqual(["number", "null"]);
  });

  it("picks nested paths keeping structure and skips missing ones", () => {
    expect(pickPaths(people[1], ["name", "address.city", "address.zip"])).toEqual({
      name: "bob",
      address: { city: "Delhi" },
    });
  });

  it("removes nested paths without mutating the input", () => {
    const original = structuredClone(people[0]);
    expect(removePaths(people[0], ["tags", "address.zip", "missing.key"])).toEqual({
      id: 1, name: "Asha", age: 31, active: true, address: { city: "Pune" },
    });
    expect(people[0]).toEqual(original);
  });

  it("leaves non-object items unchanged", () => {
    expect(pickPaths(5, ["a"])).toBe(5);
    expect(removePaths("x", ["a"])).toBe("x");
  });
});

describe("filter", () => {
  it("equals is case-insensitive and coerces numbers/booleans", () => {
    expect(where({ match: "all", conditions: [{ path: "address.city", op: "eq", value: "PUNE" }] })).toEqual([1, 3]);
    expect(where({ match: "all", conditions: [{ path: "age", op: "eq", value: "25" }] })).toEqual([2]);
    expect(where({ match: "all", conditions: [{ path: "active", op: "eq", value: "false" }] })).toEqual([2]);
  });

  it("matches array elements", () => {
    expect(where({ match: "all", conditions: [{ path: "tags", op: "eq", value: "dev" }] })).toEqual([1, 4]);
  });

  it("compares numbers and skips null/missing", () => {
    expect(where({ match: "all", conditions: [{ path: "age", op: "gte", value: "31" }] })).toEqual([1, 4]);
    expect(where({ match: "all", conditions: [{ path: "age", op: "lt", value: "100" }] })).toEqual([1, 2, 4]);
  });

  it("supports empty / exists checks", () => {
    expect(where({ match: "all", conditions: [{ path: "tags", op: "empty", value: "" }] })).toEqual([2, 3]);
    expect(where({ match: "all", conditions: [{ path: "address", op: "not_exists", value: "" }] })).toEqual([4]);
    expect(where({ match: "all", conditions: [{ path: "age", op: "exists", value: "" }] })).toEqual([1, 2, 3, 4]);
  });

  it("combines with ALL / ANY", () => {
    const conditions = [
      { path: "active", op: "eq" as const, value: "true" },
      { path: "name", op: "starts" as const, value: "d" },
    ];
    expect(where({ match: "all", conditions })).toEqual([4]);
    expect(where({ match: "any", conditions })).toEqual([1, 3, 4]);
  });

  it("ignores rows without a key", () => {
    expect(where({ match: "all", conditions: [{ path: "", op: "eq", value: "x" }] })).toEqual([1, 2, 3, 4]);
  });
});

describe("sort", () => {
  it("sorts numbers, puts null/missing last in both directions", () => {
    expect(ids(sortItems(people, [{ path: "age", dir: "asc" }]))).toEqual([2, 1, 4, 3]);
    expect(ids(sortItems(people, [{ path: "age", dir: "desc" }]))).toEqual([4, 1, 2, 3]);
  });

  it("sorts text case-insensitively with natural numbers", () => {
    const items: Json[] = [{ n: "item10" }, { n: "Item2" }, { n: "item1" }];
    expect(sortItems(items, [{ path: "n", dir: "asc" }])).toEqual([{ n: "item1" }, { n: "Item2" }, { n: "item10" }]);
  });

  it("uses later keys as tie-breakers and is stable", () => {
    const sorted = sortItems(people, [
      { path: "active", dir: "desc" },
      { path: "address.city", dir: "asc" },
    ]);
    expect(ids(sorted)).toEqual([1, 3, 4, 2]);
  });
});

describe("steps", () => {
  it("replays steps on the original and never mutates it", () => {
    const snapshot = structuredClone(people);
    const steps: Step[] = [
      { kind: "filter", group: { match: "all", conditions: [{ path: "active", op: "eq", value: "true" }] } },
      { kind: "sort", keys: [{ path: "name", dir: "desc" }] },
      { kind: "pick", paths: ["name", "address.city"] },
      { kind: "remove", paths: ["address"] },
    ];
    expect(applySteps(people, steps)).toEqual([{ name: "dev10" }, { name: "Chen" }, { name: "Asha" }]);
    expect(applySteps(people, steps.slice(0, -1))[1]).toEqual({ name: "Chen", address: { city: "pune" } });
    expect(people).toEqual(snapshot);
  });

  it("describes steps in plain words", () => {
    expect(
      describeStep({
        kind: "filter",
        group: { match: "any", conditions: [{ path: "age", op: "gt", value: "30" }, { path: "x", op: "empty", value: "" }] },
      }),
    ).toBe('Filter: age > "30" OR x is empty');
    expect(describeStep({ kind: "sort", keys: [{ path: "age", dir: "desc" }] })).toBe("Sort by: age ↓");
  });
});

describe("parse", () => {
  it("reports line and column for invalid JSON", () => {
    const result = parseJson('[\n  {"a": 1,}\n]');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.line).toBe(2);
  });

  it("finds arrays inside wrapper objects", () => {
    expect(findArrays({ meta: { total: 2 }, data: { items: [1, 2] }, list: [] })).toEqual([
      { path: "data.items", length: 2 },
      { path: "list", length: 0 },
    ]);
  });
});
