import { ReactNodeViewRenderer } from "@tiptap/react";
import {
  type MarkdownEditorExtensionOptions,
  promptExtensions,
} from "./promptExtensions";
import { PromptReferenceChip } from "./referenceMentions/PromptReferenceChip";
import { PromptReferenceNode } from "./referenceMentions/promptReferenceNode";

// Only the editor needs a React view. The server uses the same atom and Markdown rules.
const ReferenceWithChip = PromptReferenceNode.extend({
  addNodeView() {
    return ReactNodeViewRenderer(PromptReferenceChip, { as: "span" });
  },
});

export function markdownEditorExtensions(
  options: MarkdownEditorExtensionOptions = {}
) {
  return promptExtensions(options, ReferenceWithChip);
}
