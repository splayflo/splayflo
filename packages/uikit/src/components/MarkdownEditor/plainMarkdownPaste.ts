import { Extension } from "@tiptap/core";
import { Slice } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { markdownFromClipboard } from "./markdownFromClipboard";
import { plainPromptDocument } from "./plainPromptDocument";
import { isPromptReferenceMention } from "./referenceMentions/isPromptReferenceMention";
import { mapPromptReferenceMentions } from "./referenceMentions/mapPromptReferenceMentions";

/**
 * Paste uses the clipboard's plain text, parsed as Markdown, except when a
 * rich slice contains a reference whose wire identity plain text cannot express.
 *
 * ProseMirror's default prefers `text/html`, and a syntax-highlighting code
 * editor writes its highlighting there — so pasted Markdown source arrived as a
 * code block. A clipboard with no text (image, file) falls through untouched.
 */
export const PlainMarkdownPaste = Extension.create<{
  acceptsReferencePaste?: () => boolean;
}>({
  name: "plainMarkdownPaste",
  priority: 1000,

  addProseMirrorPlugins() {
    const { editor, options } = this;

    return [
      new Plugin({
        key: new PluginKey("plainMarkdownPaste"),
        props: {
          handlePaste(view, event, slice) {
            const acceptsReference = options.acceptsReferencePaste?.() ?? false;
            let hasReference = false;
            slice.content.descendants((node) => {
              if (node.type.name === "promptReference") {
                hasReference = true;
              }
              return !hasReference;
            });
            if (hasReference) {
              if (acceptsReference) {
                return false;
              }
              // A source name is literal even if it contains Markdown punctuation.
              // The rich slice also works when the clipboard has no plain-text part.
              const labelText = slice.content.textBetween(
                0,
                slice.content.size,
                "\n",
                (node) =>
                  isPromptReferenceMention(node.attrs)
                    ? `@${node.attrs.name}`
                    : "\n"
              );
              const content = plainPromptDocument(
                labelText,
                editor.schema
              ).content;
              view.dispatch(
                view.state.tr
                  .replaceSelection(Slice.maxOpen(content))
                  .scrollIntoView()
              );
              return true;
            }
            const markdown = markdownFromClipboard(event.clipboardData);
            if (markdown === null) {
              return false;
            }

            editor.commands.insertContent(
              acceptsReference
                ? markdown
                : mapPromptReferenceMentions(
                    markdown,
                    (mention) => `@${mention.name}`
                  ),
              {
                contentType: "markdown",
              }
            );

            return true;
          },
        },
      }),
    ];
  },
});
