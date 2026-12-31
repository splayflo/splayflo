import type { ScopeSelection, StepScope } from "./types";

function mergeSelections<TField extends string>(
  a: ScopeSelection<TField>,
  b: ScopeSelection<TField>
): ScopeSelection<TField> {
  if (a === "all" || b === "all") {
    return "all";
  }
  const merged = new Map<string, readonly TField[] | "all">(a);
  for (const [nodeId, fields] of b) {
    const existing = merged.get(nodeId);
    if (existing === undefined) {
      merged.set(nodeId, fields);
      continue;
    }
    if (existing === "all" || fields === "all") {
      merged.set(nodeId, "all");
      continue;
    }
    merged.set(nodeId, [...new Set([...existing, ...fields])]);
  }
  return merged;
}

/** A nested `record` widens the step it joins: structure and order with `||`, data merged, "all" wins. */
export function unionScopes(a: StepScope, b: StepScope): StepScope {
  return {
    structure: a.structure || b.structure,
    order: a.order || b.order,
    data: mergeSelections(a.data, b.data),
  };
}
