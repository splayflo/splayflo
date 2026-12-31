import { buildPromptDocument } from "./buildPromptDocument";
import { getPromptMarkdown } from "./getPromptMarkdown";

/**
 * What a fragment freshly built from `markdown` derives to, and whether it is
 * a plain prompt (Yjs editor model spec §5, "Back to the start"): the string
 * `promptFragmentToMarkdown`, or `promptFragmentToPlainText` for a plain
 * prompt, gives for it. Needs no fragment, so it can be asked after the
 * fragment has changed.
 */
export function builtPromptMarkdown(markdown: string): {
  plain: boolean;
  markdown: string;
} {
  const context = getPromptMarkdown();
  const { doc, plain } = buildPromptDocument(markdown, context);
  return {
    plain,
    markdown: plain
      ? doc.textBetween(0, doc.content.size, "\n", "\n")
      : context.manager.serialize(doc.toJSON()),
  };
}
