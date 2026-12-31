import { ORDERED_LIST_MARKER_PATTERN } from "@tiptap/extension-list";

export const EDITOR_TOOL_BUTTON_CLASS =
  "rounded p-1 text-muted-foreground transition-colors hover:bg-glass-inset-bg hover:text-foreground";

/**
 * The placeholder is the empty paragraph's `::before`. It takes its full
 * height, so a placeholder that wraps grows the field instead of spilling past
 * a one-line field's edge, and gives back one 22px line (`-mb-5.5`, the
 * `/5.5` leading) so the caret's line overlaps its last line rather than
 * sitting under it.
 */
export const EDITOR_PROSE_CLASSES =
  "text-[15px]/5.5 text-foreground [&_.ProseMirror]:min-h-full [&_.ProseMirror]:max-w-3xl [&_.ProseMirror]:flex-1 [&_.ProseMirror]:outline-none [&_.ProseMirror>*+*]:mt-2 [&_a]:underline [&_blockquote]:border-glass-inset-border [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_code]:rounded [&_code]:bg-glass-inset-bg [&_code]:px-1 [&_code]:font-mono [&_code]:text-xs [&_h1]:font-semibold [&_h1]:text-base [&_h2]:font-semibold [&_h2]:text-[15px] [&_h3]:font-medium [&_h3]:text-[15px] [&_li]:ml-4 [&_ol]:list-decimal [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-glass-inset-bg [&_pre]:p-2 [&_ul]:list-disc [&_.is-editor-empty]:before:pointer-events-none [&_.is-editor-empty]:before:block [&_.is-editor-empty]:before:-mb-5.5 [&_.is-editor-empty]:before:text-muted-foreground [&_.is-editor-empty]:before:content-[attr(data-placeholder)]";

/**
 * One line that opens an ordered list item — the pattern
 * `@tiptap/extension-list` matches each line against before it builds a list.
 */
export const ORDERED_LIST_ITEM_LINE = new RegExp(
  `^(\\s*)(${ORDERED_LIST_MARKER_PATTERN})([.)])\\s+(.*)$`
);
