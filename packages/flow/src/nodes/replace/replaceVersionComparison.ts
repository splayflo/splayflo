import { isImageMediaRef } from "@/assets/isImageMediaRef";
import { isMediaRef } from "@/assets/isMediaRef";
import type { FlowLlmHistoryVersion } from "@/llmHistory/types";
import type { ReplaceComparison } from "./comparisonTypes";

/** The caller establishes that this is a Replace history, whose first input is the clean source. */
export function replaceVersionComparison(
  nodeId: string,
  version: FlowLlmHistoryVersion
): ReplaceComparison | null {
  const after = version.media;
  if (!(isMediaRef(after) && isImageMediaRef(after))) {
    return null;
  }
  const original = version.gen.inputMedia?.[0];
  return {
    key: JSON.stringify([nodeId, version.id]),
    nodeId,
    versionId: version.id,
    versionNumber: version.number,
    before: isMediaRef(original) && isImageMediaRef(original) ? original : null,
    after,
  };
}
