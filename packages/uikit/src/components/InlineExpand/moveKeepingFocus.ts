/**
 * Moves `node` to the end of `parent`. A node that leaves the document loses
 * focus, the text selection inside it, and its scroll offsets, so a field that
 * held focus gets focus and selection back, with the caret scrolled into view.
 */
export function moveKeepingFocus(node: Node, parent: Node): void {
  const active = document.activeElement;
  const focused =
    active instanceof HTMLElement && node.contains(active) ? active : null;
  const selection = document.getSelection();
  const anchor = selection?.anchorNode ?? null;
  const caret = selection?.focusNode ?? null;
  // An <input> keeps its own selection. Only a selection inside a
  // contenteditable field is lost with the move.
  const saved =
    focused &&
    selection &&
    anchor &&
    caret &&
    focused.contains(anchor) &&
    focused.contains(caret)
      ? {
          anchor,
          anchorOffset: selection.anchorOffset,
          caret,
          caretOffset: selection.focusOffset,
        }
      : null;

  parent.appendChild(node);

  if (!focused) {
    return;
  }
  focused.focus({ preventScroll: true });
  if (!(saved && selection)) {
    return;
  }
  selection.setBaseAndExtent(
    saved.anchor,
    saved.anchorOffset,
    saved.caret,
    saved.caretOffset
  );
  const caretElement =
    saved.caret instanceof Element ? saved.caret : saved.caret.parentElement;
  caretElement?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
