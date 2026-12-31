import { isRecord } from "@/utils/isRecord";
import { FLOW_CHAT_HISTORY_SCHEMA_VERSION } from "./constants";
import { isFlowChatMessage } from "./isFlowChatMessage";
import type { FlowChatHistoryRecord, FlowChatMessage } from "./types";

/** A conversation has no version cap: every message is kept. */
export function isFlowChatHistoryRecord(
  value: unknown
): value is FlowChatHistoryRecord {
  if (
    !(
      isRecord(value) &&
      value.schemaVersion === FLOW_CHAT_HISTORY_SCHEMA_VERSION &&
      typeof value.canvasId === "string" &&
      value.canvasId.length > 0 &&
      typeof value.nodeId === "string" &&
      value.nodeId.length > 0 &&
      value.selectedVersionId === null &&
      typeof value.nextVersionNumber === "number" &&
      Number.isInteger(value.nextVersionNumber) &&
      value.nextVersionNumber >= 1 &&
      typeof value.updatedAt === "number" &&
      Number.isFinite(value.updatedAt) &&
      value.updatedAt >= 0 &&
      Array.isArray(value.versions) &&
      value.versions.every(isFlowChatMessage)
    )
  ) {
    return false;
  }
  const versions: readonly FlowChatMessage[] = value.versions;
  const ids = new Set(versions.map((message) => message.id));
  const newestFirst = versions.every((message, index) => {
    const previous = versions[index - 1];
    return (
      index === 0 ||
      (previous !== undefined && previous.number > message.number)
    );
  });
  const newest = versions[0];
  return (
    ids.size === versions.length &&
    newestFirst &&
    (newest === undefined || value.nextVersionNumber > newest.number)
  );
}
