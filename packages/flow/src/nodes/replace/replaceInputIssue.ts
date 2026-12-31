import type { RoutingOperation } from "@splayflo/models/contracts/types";
import { checkReplaceImageLimits } from "./checkReplaceImageLimits";
import { REPLACE_FIND_PROMPT } from "./constants";
import { readReplaceFormat } from "./readReplaceFormat";
import { readReplaceResolution } from "./readReplaceResolution";
import { replacementPrompt } from "./replacementPrompt";
import type { ReplaceImage, ReplacePlan } from "./types";

/** Check known constraints before Run. The marked file's final size is checked after encoding. */
export function replaceInputIssue(
  operation: RoutingOperation,
  source: ReplaceImage,
  plan?: ReplacePlan,
  resolution?: unknown
): string | undefined {
  try {
    if (operation.output.datatype === "text") {
      checkReplaceImageLimits(operation, [source], REPLACE_FIND_PROMPT, []);
      return;
    }
    const format = readReplaceFormat(operation, source.mime);
    const selected = readReplaceResolution(operation, resolution);
    if (selected.issue) {
      return selected.issue;
    }
    if (plan) {
      checkReplaceImageLimits(
        operation,
        [source, ...plan.references],
        replacementPrompt(plan),
        [...selected.settings, format]
      );
    }
  } catch (error) {
    return error instanceof Error
      ? error.message
      : "Choose a compatible model for these images.";
  }
}
