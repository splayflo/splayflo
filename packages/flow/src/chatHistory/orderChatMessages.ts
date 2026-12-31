import type {
  FlowChatHistoryRecord,
  FlowChatMessage,
  FlowChatReply,
} from "./types";

function byNumber(a: FlowChatMessage, b: FlowChatMessage): number {
  return a.number - b.number;
}

/**
 * Oldest first, each reply right after the user message it answers (replies
 * to one message by number). A reply whose message is gone sits by its
 * number. A reply can carry a higher number than a question asked after
 * the one it answers (two devices sending at once), so the order follows
 * `replyTo`, never the numbers alone.
 */
export function orderChatMessages(
  record: FlowChatHistoryRecord
): readonly FlowChatMessage[] {
  const sorted = record.versions.toSorted(byNumber);
  const userIds = new Set(
    sorted.filter((message) => message.role === "user").map(({ id }) => id)
  );
  const repliesByMessage = new Map<string, FlowChatReply[]>();
  for (const message of sorted) {
    if (message.role === "assistant" && userIds.has(message.replyTo)) {
      repliesByMessage.set(message.replyTo, [
        ...(repliesByMessage.get(message.replyTo) ?? []),
        message,
      ]);
    }
  }
  return sorted.flatMap((message) => {
    if (message.role === "user") {
      return [message, ...(repliesByMessage.get(message.id) ?? [])];
    }
    return userIds.has(message.replyTo) ? [] : [message];
  });
}
