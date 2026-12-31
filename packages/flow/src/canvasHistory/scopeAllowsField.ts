import type { ScopeSelection } from "./types";

/** Whether a step with this selection may record that field of that node. */
export function scopeAllowsField<TField extends string>(
  selection: ScopeSelection<TField>,
  nodeId: string,
  field: TField
): boolean {
  if (selection === "all") {
    return true;
  }
  const fields = selection.get(nodeId);
  if (fields === undefined) {
    return false;
  }
  return fields === "all" || fields.includes(field);
}
