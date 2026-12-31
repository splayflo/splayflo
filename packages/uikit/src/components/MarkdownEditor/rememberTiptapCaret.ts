import type { Editor } from "@tiptap/core";

export type TiptapCaretRange = { from: number; to: number };

export function rememberTiptapCaret(editor: Editor): TiptapCaretRange {
  return {
    from: editor.state.selection.from,
    to: editor.state.selection.to,
  };
}
