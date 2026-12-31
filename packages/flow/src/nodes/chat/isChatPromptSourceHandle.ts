import { CHAT_PROMPT_SOURCE_PREFIX } from "./constants";

export function isChatPromptSourceHandle(
  handle: string | null | undefined
): boolean {
  return (
    typeof handle === "string" &&
    handle.startsWith(CHAT_PROMPT_SOURCE_PREFIX) &&
    handle.length > CHAT_PROMPT_SOURCE_PREFIX.length
  );
}
