import { isGenerationHistoryVersion } from "@splayflo/sync";
import { toMediaRef } from "@/assets/toMediaRef";
import { isGenerationMeta } from "./isGenerationMeta";
import type { FlowLlmHistoryVersion } from "./types";

export function isFlowLlmHistoryVersion(
  value: unknown
): value is FlowLlmHistoryVersion {
  return (
    isGenerationHistoryVersion(value) &&
    (value.media === undefined || toMediaRef(value.media) !== undefined) &&
    isGenerationMeta(value.gen)
  );
}
