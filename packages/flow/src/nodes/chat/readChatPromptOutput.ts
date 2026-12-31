import { isRecord } from "@/utils/isRecord";
import type { PromptRevision } from "./types";

// The mounted Chat projects its stored prompts here so downstream nodes see
// data changes through their usual React Flow subscriptions. Symbol keys are
// skipped by canvas serialization and cloning. History owns the prompt text.
export const CHAT_PROMPT_OUTPUTS = Symbol("chat-prompt-outputs");

export type ChatPromptSourceData = Record<string, unknown> & {
  [CHAT_PROMPT_OUTPUTS]?: ReadonlyMap<string, PromptRevision>;
};

export function readChatPromptOutput(
  data: unknown,
  handle: string | null | undefined
): PromptRevision | undefined {
  if (!(handle && isRecord(data))) {
    return undefined;
  }
  const source: ChatPromptSourceData = data;
  return source[CHAT_PROMPT_OUTPUTS]?.get(handle);
}
