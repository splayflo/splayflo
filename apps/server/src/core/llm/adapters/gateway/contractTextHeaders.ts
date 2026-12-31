import type { TextRequest } from "@/core/llm/types";

/**
 * The gateway keeps a conversation on the provider endpoint that holds its
 * cache when every request names the same session (`x-session-affinity`).
 */
export function contractTextHeaders(
  route: NonNullable<TextRequest["contractRoute"]>
): Record<string, string> {
  return route.conversation
    ? { "x-session-affinity": route.conversation.sessionId }
    : {};
}
