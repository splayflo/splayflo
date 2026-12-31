import { compactLegacyGenerationHistory } from "@splayflo/sync";
import type { FlowLlmHistoryRecord } from "./types";

export function compactLlmHistoryVersions(
  record: FlowLlmHistoryRecord,
  updatedAt: number
): FlowLlmHistoryRecord {
  return compactLegacyGenerationHistory(record, updatedAt);
}
