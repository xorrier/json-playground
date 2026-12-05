import { describeCondition, filterItems, type FilterGroup } from "./filter";
import { pickPaths, removePaths, type Json } from "./paths";
import { sortItems, type SortKey } from "./sort";

export type Step =
  | { kind: "filter"; group: FilterGroup }
  | { kind: "pick"; paths: string[] }
  | { kind: "remove"; paths: string[] }
  | { kind: "sort"; keys: SortKey[] };

export function applyStep(items: Json[], step: Step): Json[] {
  switch (step.kind) {
    case "filter":
      return filterItems(items, step.group);
    case "pick":
      return items.map((item) => pickPaths(item, step.paths));
    case "remove":
      return items.map((item) => removePaths(item, step.paths));
    case "sort":
      return sortItems(items, step.keys);
  }
}

/** Replays every step on top of the original data. */
export function applySteps(original: Json[], steps: Step[]): Json[] {
  return steps.reduce(applyStep, original);
}

export function describeStep(step: Step): string {
  switch (step.kind) {
    case "filter": {
      const joiner = step.group.match === "all" ? " AND " : " OR ";
      return `Filter: ${step.group.conditions.filter((c) => c.path).map(describeCondition).join(joiner)}`;
    }
    case "pick":
      return `Keep keys: ${step.paths.join(", ")}`;
    case "remove":
      return `Remove keys: ${step.paths.join(", ")}`;
    case "sort":
      return `Sort by: ${step.keys
        .filter((k) => k.path)
        .map((k) => `${k.path} ${k.dir === "asc" ? "↑" : "↓"}`)
        .join(", ")}`;
  }
}
