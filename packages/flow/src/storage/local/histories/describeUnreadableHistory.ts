import type { HistoryKind } from "@/storage/types";
import { isRecord } from "@/utils/isRecord";
import {
  UNREADABLE_INVALID,
  UNREADABLE_NO_GENERATION,
  UNREADABLE_NOT_A_RECORD,
  UNREADABLE_OTHER_OWNER,
} from "./constants";

/**
 * Why a stored history value failed validation, in words a log line and the
 * history audit can group by. Called only for a value the validators
 * refused. One cause is told apart because it decides what to do about old
 * data: LLM versions saved before every version had to carry its generation
 * record.
 */
export function describeUnreadableHistory(
  kind: HistoryKind,
  value: unknown,
  canvasId: string,
  nodeId: string
): string {
  if (!isRecord(value)) {
    return UNREADABLE_NOT_A_RECORD;
  }
  if (
    typeof value.canvasId === "string" &&
    typeof value.nodeId === "string" &&
    (value.canvasId !== canvasId || value.nodeId !== nodeId)
  ) {
    return UNREADABLE_OTHER_OWNER;
  }
  if (
    kind === "llm" &&
    Array.isArray(value.versions) &&
    value.versions.some((version) => isRecord(version) && !("gen" in version))
  ) {
    return UNREADABLE_NO_GENERATION;
  }
  return UNREADABLE_INVALID;
}
