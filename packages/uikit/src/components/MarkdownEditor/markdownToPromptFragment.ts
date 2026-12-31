import { prosemirrorToYXmlFragment } from "@tiptap/y-tiptap";
import type * as Y from "yjs";
import { buildPromptDocument } from "./buildPromptDocument";
import { getPromptMarkdown } from "./getPromptMarkdown";

/**
 * Fills an empty `fragment`, already in its document, with a prompt string
 * (Yjs editor model spec §5, "The converters"). Run it inside the caller's
 * transaction: y-tiptap's writer opens one with its sync origin, which would
 * otherwise be captured as typing. Returns whether the prompt is plain text.
 */
export function markdownToPromptFragment(
  markdown: string,
  fragment: Y.XmlFragment
): { plain: boolean } {
  const built = buildPromptDocument(markdown, getPromptMarkdown());
  built.doc.check();
  prosemirrorToYXmlFragment(built.doc, fragment);
  return { plain: built.plain };
}
