import { payloadToString } from "@/nodes/llm/payloadToString/payloadToString";
import type { LlmResolvedInput } from "@/nodes/llm/types";

/**
 * The text a single wired socket (Context, User, Model) carries, or `null`
 * when it carries nothing: a wire whose source node is gone resolves to
 * `null`, and text that is blank once trimmed is nothing. The runner refuses
 * on `null`, so a wired socket never falls back to the node's hidden typed
 * value.
 */
export function wiredText(
  resolved: LlmResolvedInput[] | LlmResolvedInput | null
): string | null {
  if (resolved === null || Array.isArray(resolved)) {
    return null;
  }
  const text = payloadToString(resolved.payload);
  return text.trim() === "" ? null : text;
}
