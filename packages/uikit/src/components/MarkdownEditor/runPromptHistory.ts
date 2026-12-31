import { TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/**
 * Runs a bound prompt's undo or redo, then puts the caret where the text
 * changed: after an undo of typing, where the typing began; after a redo,
 * after the text it put back. y-tiptap rebuilds the editor's document after
 * every outside change and puts the caret back from where it was before that
 * change, which after undoing typing at the start of a prompt is its end.
 */
export function runPromptHistory(view: EditorView, action: () => void): void {
  const before = view.state.doc;
  action();
  const after = view.state.doc;
  if (view.isDestroyed || after === before) {
    return;
  }
  const start = before.content.findDiffStart(after.content);
  if (start === null) {
    return;
  }
  const end = before.content.findDiffEnd(after.content);
  const position = Math.min(
    Math.max(start, end?.b ?? start),
    after.content.size
  );
  view.dispatch(
    view.state.tr
      .setSelection(TextSelection.near(after.resolve(position)))
      .setMeta("addToHistory", false)
      .scrollIntoView()
  );
}
