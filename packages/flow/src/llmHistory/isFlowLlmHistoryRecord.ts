import { isGenerationHistoryRecord } from "@splayflo/sync";
import { isFlowLlmHistoryVersion } from "./isFlowLlmHistoryVersion";
import type { FlowLlmHistoryRecord } from "./types";

export function isFlowLlmHistoryRecord(
  value: unknown
): value is FlowLlmHistoryRecord {
  return isGenerationHistoryRecord(value, isFlowLlmHistoryVersion);
}
