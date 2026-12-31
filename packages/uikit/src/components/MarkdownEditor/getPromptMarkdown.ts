import { getSchema } from "@tiptap/core";
import { MarkdownManager } from "@tiptap/markdown";
import type { Schema } from "@tiptap/pm/model";
import { createEditorMarked } from "./createEditorMarked";
import { promptExtensions } from "./promptExtensions";

export type PromptMarkdown = {
  schema: Schema;
  manager: MarkdownManager;
};

let shared: PromptMarkdown | null = null;

/**
 * Share the bound editor’s schema and Markdown rules without loading the chip
 * view. Build once on first use with a separate `marked` instance. Both paths
 * disable undo and trailing paragraphs so they serialize the same document.
 */
export function getPromptMarkdown(): PromptMarkdown {
  if (shared === null) {
    const extensions = promptExtensions({
      undoRedo: false,
      trailingNode: false,
    });
    shared = {
      schema: getSchema(extensions),
      manager: new MarkdownManager({
        marked: createEditorMarked(),
        extensions,
      }),
    };
  }
  return shared;
}
