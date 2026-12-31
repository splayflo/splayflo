import { PROMPT_REFERENCE_PREFIX, PROMPT_REFERENCE_TOKEN } from "./constants";
import { isPromptReferenceMention } from "./isPromptReferenceMention";
import type { PromptReferenceMention } from "./types";

const tokenAtStart = new RegExp(`^${PROMPT_REFERENCE_TOKEN.source}`, "u");

/** Read one atom at the current Markdown lexer position. Ordinary text falls through. */
export function readPromptReferenceToken(
  source: string
): { raw: string; mention: PromptReferenceMention } | undefined {
  if (!source.startsWith(PROMPT_REFERENCE_PREFIX)) {
    return;
  }
  const match = tokenAtStart.exec(source);
  if (match?.[1] === undefined) {
    return;
  }
  try {
    const value: unknown = JSON.parse(decodeURIComponent(match[1]));
    if (isPromptReferenceMention(value)) {
      return { raw: match[0], mention: value };
    }
  } catch {
    // A malformed paste is literal text.
  }
}
