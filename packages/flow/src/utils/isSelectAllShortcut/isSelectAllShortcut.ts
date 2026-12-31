type ShortcutEvent = Pick<
  KeyboardEvent,
  "key" | "code" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey"
>;

const LATIN_LETTER = /^[a-z]$/;

/**
 * Cmd+A / Ctrl+A. Reads the key by character, and falls back to the physical
 * key when the character is not Latin, the same way `matchHistoryShortcut`
 * does, so the shortcut works on a Russian layout too.
 */
export function isSelectAllShortcut(event: ShortcutEvent): boolean {
  if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) {
    return false;
  }
  const typed = event.key.toLowerCase();
  if (LATIN_LETTER.test(typed)) {
    return typed === "a";
  }
  return event.code === "KeyA";
}
