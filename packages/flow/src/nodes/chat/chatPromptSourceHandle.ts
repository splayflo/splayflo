import { CHAT_PROMPT_SOURCE_PREFIX } from "./constants";

/** A prompt block keeps its socket across renames and revisions. */
export function chatPromptSourceHandle(blockId: string): string {
  return `${CHAT_PROMPT_SOURCE_PREFIX}${blockId}`;
}
