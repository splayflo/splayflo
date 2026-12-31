import type { FlowChatMessage } from "@/chatHistory/types";

/**
 * The tokens a send would resend without the cache, or null when nothing that
 * breaks it changed. The key is judged against the newest reply whatever its
 * status: a stopped reply has no usage, but it already ran under its key. The
 * count is the newest reply's that has one; null when no reply has.
 */
export function chatCacheWarning(
  ordered: readonly FlowChatMessage[],
  nextCacheKey: string
): number | null {
  const newest = ordered.findLast((message) => message.role === "assistant");
  if (
    newest?.role !== "assistant" ||
    newest.request.cacheKey === nextCacheKey
  ) {
    return null;
  }
  const counted = ordered.findLast(
    (message) =>
      message.role === "assistant" && message.usage?.inputTokens !== undefined
  );
  if (counted?.role !== "assistant") {
    return null;
  }
  return counted.usage?.inputTokens ?? null;
}
