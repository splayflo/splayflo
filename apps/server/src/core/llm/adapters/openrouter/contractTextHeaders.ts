import type { TextRequest } from "@/core/llm/types";

/**
 * OpenRouter keys a conversation's route by its session (`x-session-id`);
 * without one it hashes the first messages, so a Context edit would move it.
 */
export function contractTextHeaders(
  route: NonNullable<TextRequest["contractRoute"]>
): Record<string, string> {
  return route.conversation
    ? { "x-session-id": route.conversation.sessionId }
    : {};
}
