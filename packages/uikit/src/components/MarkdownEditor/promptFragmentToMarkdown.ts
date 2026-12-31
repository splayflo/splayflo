import { yXmlFragmentToProseMirrorRootNode } from "@tiptap/y-tiptap";
import type * as Y from "yjs";
import { getPromptMarkdown } from "./getPromptMarkdown";

/** A prompt fragment as the Markdown a bound editor's `getMarkdown()` gives. */
export function promptFragmentToMarkdown(fragment: Y.XmlFragment): string {
  const { schema, manager } = getPromptMarkdown();
  return manager.serialize(
    yXmlFragmentToProseMirrorRootNode(fragment, schema).toJSON()
  );
}
