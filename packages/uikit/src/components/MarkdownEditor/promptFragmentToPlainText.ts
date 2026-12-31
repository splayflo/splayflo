import { yXmlFragmentToProseMirrorRootNode } from "@tiptap/y-tiptap";
import type * as Y from "yjs";
import { getPromptMarkdown } from "./getPromptMarkdown";
import { encodePromptReferenceToken } from "./referenceMentions/encodePromptReferenceToken";
import { isPromptReferenceMention } from "./referenceMentions/isPromptReferenceMention";

/**
 * A plain prompt's text (spec Decisions, row 29): its blocks' text joined by
 * newlines, a line break as a newline. Nothing is escaped.
 */
export function promptFragmentToPlainText(fragment: Y.XmlFragment): string {
  const doc = yXmlFragmentToProseMirrorRootNode(
    fragment,
    getPromptMarkdown().schema
  );
  return doc.textBetween(0, doc.content.size, "\n", (leaf) =>
    leaf.type.name === "promptReference" && isPromptReferenceMention(leaf.attrs)
      ? encodePromptReferenceToken(leaf.attrs)
      : "\n"
  );
}
