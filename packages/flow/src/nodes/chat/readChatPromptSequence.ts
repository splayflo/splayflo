import type { SequencePrompt } from "@/nodes/sequences/types";
import { isRecord } from "@/utils/isRecord";
import { CHAT_PROMPT_SOURCE_PREFIX } from "./constants";
import {
  CHAT_PROMPT_OUTPUTS,
  type ChatPromptSourceData,
} from "./readChatPromptOutput";
import type { PromptRevision } from "./types";

const EMPTY: readonly SequencePrompt[] = [];
const sequences = new WeakMap<
  ReadonlyMap<string, PromptRevision>,
  readonly SequencePrompt[]
>();

/** Chat replaces the projected map when saved history changes. Both kinds of output
 * therefore serve the same revision, including after the history hydrates. */
export function readChatPromptSequence(
  data: unknown
): readonly SequencePrompt[] {
  if (!isRecord(data)) {
    return EMPTY;
  }
  const source: ChatPromptSourceData = data;
  const outputs = source[CHAT_PROMPT_OUTPUTS];
  if (!outputs?.size) {
    return EMPTY;
  }
  const cached = sequences.get(outputs);
  if (cached) {
    return cached;
  }
  const sequence = Array.from(outputs, ([handle, latest], order) => ({
    key: handle.slice(CHAT_PROMPT_SOURCE_PREFIX.length),
    label: latest.name,
    prompt: latest.body,
    order,
  }));
  sequences.set(outputs, sequence);
  return sequence;
}
