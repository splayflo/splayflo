import { CHAT_PROMPT_BLOCK_RULES } from "./constants";

/** The system message of every chat request: the chat's Context, then the prompt-block rules. */
export function chatSystemText(context: string): string {
  return context.trim() === ""
    ? CHAT_PROMPT_BLOCK_RULES
    : `${context}\n\n${CHAT_PROMPT_BLOCK_RULES}`;
}
