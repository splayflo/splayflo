import type { ScopeSelection, StepScope } from "./types";

function selectionsOverlap<TField extends string>(
  a: ScopeSelection<TField>,
  b: ScopeSelection<TField>
): boolean {
  if (a === "all") {
    return b === "all" || b.size > 0;
  }
  if (b === "all") {
    return a.size > 0;
  }
  for (const [nodeId, fieldsA] of a) {
    const fieldsB = b.get(nodeId);
    if (fieldsB === undefined) {
      continue;
    }
    if (fieldsA === "all" || fieldsB === "all") {
      return true;
    }
    if (fieldsA.some((field) => fieldsB.includes(field))) {
      return true;
    }
  }
  return false;
}

/** Whether two open steps could record the same thing. */
export function scopesOverlap(a: StepScope, b: StepScope): boolean {
  if (a.structure && b.structure) {
    return true;
  }
  if (a.order && b.order) {
    return true;
  }
  return selectionsOverlap(a.data, b.data);
}
