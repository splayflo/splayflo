import type { MarkdownTokenizer } from "@tiptap/core";
import { ORDERED_LIST_ITEM_LINE } from "./MarkdownEditor.constants";

/**
 * The ordered-list tokenizer, handed `src` only when its first line opens an
 * ordered list item.
 *
 * marked calls every block tokenizer at every block, with the whole rest of
 * the document. `@tiptap/extension-list` splits that rest into lines before it
 * looks at the first one, so parsing cost one full split per block — quadratic
 * in document size: 100 KB lexed in 100 ms, 200 KB in 230 ms. Its first check
 * is this same pattern on the first line, and a miss returns nothing, so
 * checking up front changes no result.
 */
export function guardOrderedListTokenizer(
  tokenizer: MarkdownTokenizer
): MarkdownTokenizer {
  return {
    ...tokenizer,
    tokenize: (src, tokens, lexer) => {
      const lineEnd = src.indexOf("\n");
      const firstLine = lineEnd === -1 ? src : src.slice(0, lineEnd);

      return ORDERED_LIST_ITEM_LINE.test(firstLine)
        ? tokenizer.tokenize(src, tokens, lexer)
        : undefined;
    },
  };
}
