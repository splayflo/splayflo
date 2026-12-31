import type { Editor } from "@tiptap/core";
import type { TiptapCaretRange } from "./rememberTiptapCaret";

export function applyTiptapCaret(
  editor: Editor,
  caret: TiptapCaretRange
): void {
  editor.commands.setTextSelection({ from: caret.from, to: caret.to });
}
