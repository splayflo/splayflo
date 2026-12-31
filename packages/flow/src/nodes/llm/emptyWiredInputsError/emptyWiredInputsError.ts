import { formatInputLabel } from "@/nodes/llm/formatInputLabel/formatInputLabel";
import { isEmptyPayload } from "@/nodes/llm/isEmptyPayload/isEmptyPayload";
import type { LlmResolvedInput } from "@/nodes/llm/types";

/**
 * The refusal for wired inputs that produced nothing, naming each the way
 * the Inputs roster does (`formatInputLabel`) in rank order, or `null` when
 * every input produced.
 * Collection parts share their wire's number, so each number is named once.
 */
export function emptyWiredInputsError(
  inputs: readonly LlmResolvedInput[]
): string | null {
  const named = new Set<number>();
  const parts: string[] = [];
  for (const input of inputs) {
    if (!isEmptyPayload(input.payload) || named.has(input.inputIndex)) {
      continue;
    }
    named.add(input.inputIndex);
    parts.push(formatInputLabel(input.inputIndex, input.sourceLabel));
  }
  return parts.length === 0 ? null : `${parts.join(", ")} produced nothing`;
}
