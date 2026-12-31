import type { ModelSummary } from "@splayflo/models";
import { chatOperation } from "./chatOperation";

/** Catalog models that hold a conversation: text output, a messages policy with `conversation` and Context as a system message. */
export function chatModels(
  models: readonly ModelSummary[]
): readonly ModelSummary[] {
  return models.filter(
    (model) =>
      model.outputModality === "text" && chatOperation(model) !== undefined
  );
}
