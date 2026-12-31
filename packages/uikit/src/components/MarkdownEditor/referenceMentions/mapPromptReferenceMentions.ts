import { getPromptMarkdown } from "@/components/MarkdownEditor/getPromptMarkdown";
import { PROMPT_REFERENCE_PREFIX, PROMPT_REFERENCE_TOKEN } from "./constants";
import { encodePromptReferenceToken } from "./encodePromptReferenceToken";
import { readPromptReferenceToken } from "./readPromptReferenceToken";
import type { PromptReferenceMention } from "./types";

/**
 * Replace authored atoms in-place. The prompt's lexer decides which occurrences
 * are atoms: an identical example inside a code block must stay literal. Tagging
 * each occurrence by source offset lets us reuse that lexer without reserializing
 * ordinary Markdown (which would normalize whitespace and punctuation).
 */
export function mapPromptReferenceMentions(
  markdown: string,
  replace: (mention: PromptReferenceMention) => string
): string {
  if (!markdown.includes(PROMPT_REFERENCE_PREFIX)) {
    return markdown;
  }
  const occurrences = new Map<number, PromptReferenceMention>();
  const annotated = markdown.replace(
    PROMPT_REFERENCE_TOKEN,
    (raw: string, _encoded: string, offset: number) => {
      const token = readPromptReferenceToken(raw);
      if (!token) {
        return raw;
      }
      occurrences.set(offset, token.mention);
      return encodePromptReferenceToken({
        ...token.mention,
        edgeId: String(offset),
      });
    }
  );
  if (occurrences.size === 0) {
    return markdown;
  }
  const { manager } = getPromptMarkdown();
  const parsed = manager.parse(annotated);
  const pending = [parsed];
  const atoms = new Set<number>();
  while (pending.length > 0) {
    const node = pending.pop();
    if (
      node?.type === "promptReference" &&
      typeof node.attrs?.edgeId === "string"
    ) {
      atoms.add(Number(node.attrs.edgeId));
    } else if (node?.content) {
      for (const child of node.content) {
        pending.push(child);
      }
    }
  }
  return markdown.replace(
    PROMPT_REFERENCE_TOKEN,
    (raw: string, _encoded: string, offset: number) => {
      const mention = occurrences.get(offset);
      return mention && atoms.has(offset) ? replace(mention) : raw;
    }
  );
}
