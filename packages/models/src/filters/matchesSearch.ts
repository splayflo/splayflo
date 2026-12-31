import type { ModelSummary } from "../types";

export function matchesSearch(model: ModelSummary, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return (
    needle === "" ||
    model.id.toLowerCase().includes(needle) ||
    model.name.toLowerCase().includes(needle)
  );
}
