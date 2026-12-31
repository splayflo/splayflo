import type { Extensions } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { createEditorMarked } from "./createEditorMarked";
import { LinearOrderedList } from "./linearOrderedList";
import { PlainMarkdownPaste } from "./plainMarkdownPaste";
import { PromptReferenceNode } from "./referenceMentions/promptReferenceNode";

export type MarkdownEditorExtensionOptions = {
  placeholder?: string | (() => string);
  acceptsReferencePaste?: () => boolean;
  /** False drops StarterKit's own undo: a bound prompt's undo is the canvas's. */
  undoRedo?: boolean;
  /**
   * False drops StarterKit's `TrailingNode`, which adds an empty paragraph
   * after a last block that is not one, on the editor's first transaction.
   */
  trailingNode?: boolean;
};

export function promptExtensions(
  {
    placeholder,
    acceptsReferencePaste,
    undoRedo = true,
    trailingNode = true,
  }: MarkdownEditorExtensionOptions,
  referenceNode = PromptReferenceNode
): Extensions {
  return [
    StarterKit.configure({
      orderedList: false,
      ...(undoRedo ? {} : { undoRedo: false }),
      ...(trailingNode ? {} : { trailingNode: false }),
    }),
    LinearOrderedList,
    referenceNode,
    Markdown.configure({ marked: createEditorMarked() }),
    PlainMarkdownPaste.configure({ acceptsReferencePaste }),
    Placeholder.configure({ placeholder: placeholder ?? "" }),
  ];
}
