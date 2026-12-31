import type { ModelSummary } from "@splayflo/models";
import { findMuseAction } from "@/nodes/llm/findMuseAction";
import type { ReplaceOperation } from "./types";

export function findReplaceOperation(
  models: readonly ModelSummary[],
  modelRef: string
): ReplaceOperation | null {
  return findMuseAction(models, "replace", modelRef);
}
