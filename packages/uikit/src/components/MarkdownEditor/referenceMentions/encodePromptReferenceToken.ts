import { PROMPT_REFERENCE_PREFIX } from "./constants";
import type { PromptReferenceMention } from "./types";

/** Persist identity and a fallback label. Transient picker metadata must never enter a prompt. */
export function encodePromptReferenceToken({
  edgeId,
  kind,
  name,
  sourceHandle,
  sourceId,
}: PromptReferenceMention): string {
  const data = JSON.stringify({ edgeId, kind, name, sourceId, sourceHandle });
  // Keep Markdown delimiters out of the payload, including an asterisk inside a source name.
  const encoded = encodeURIComponent(data).replace(
    /[!'()*_~.-]/gu,
    (char) => `%${char.charCodeAt(0).toString(16)}`
  );
  return `${PROMPT_REFERENCE_PREFIX}${encoded}]`;
}
