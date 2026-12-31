import type {
  FlowChatHistoryRecord,
  FlowChatMessage,
  NewChatMessage,
} from "./types";

/** Numbers the message from the record's counter and puts it first. */
export function appendChatMessage(
  record: FlowChatHistoryRecord,
  message: NewChatMessage,
  now: number
): { record: FlowChatHistoryRecord; message: FlowChatMessage } {
  const numbered: FlowChatMessage = {
    ...message,
    number: record.nextVersionNumber,
  };
  return {
    message: numbered,
    record: {
      ...record,
      versions: [numbered, ...record.versions],
      nextVersionNumber: record.nextVersionNumber + 1,
      updatedAt: now,
    },
  };
}
