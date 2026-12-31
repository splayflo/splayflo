/** The subset of `DataTransfer` this needs. Structural so tests can pass a
 *  plain object without a type assertion. */
export type ClipboardLike = {
  getData: (type: string) => string;
};

/**
 * The clipboard's plain-text flavour, or `null` when there is nothing usable.
 *
 * A Markdown editor treats `text/plain` as the source of truth: the `text/html`
 * flavour a code editor writes is syntax highlighting, not document structure,
 * and ProseMirror's default preference for it turns pasted Markdown into a code
 * block. Returning `null` lets the caller fall through to ProseMirror, which is
 * what image and file pastes need.
 */
export function markdownFromClipboard(
  data: ClipboardLike | null | undefined
): string | null {
  const text = data?.getData("text/plain") ?? "";

  return text.trim() === "" ? null : text;
}
