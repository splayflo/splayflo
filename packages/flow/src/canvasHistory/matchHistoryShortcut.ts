type ShortcutEvent = Pick<
  KeyboardEvent,
  "key" | "code" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey"
>;

const LATIN_LETTER = /^[a-z]$/;

/**
 * Reads the key by character, and falls back to the physical key when the
 * character is not Latin. ProseMirror's keymap does the same with the legacy
 * key code, so Cmd+Z means the same inside a text field and outside it.
 */
export function matchHistoryShortcut(
  event: ShortcutEvent
): "undo" | "redo" | null {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) {
    return null;
  }
  const typed = event.key.toLowerCase();
  let letter = "";
  if (LATIN_LETTER.test(typed)) {
    letter = typed;
  } else if (event.code === "KeyZ") {
    letter = "z";
  } else if (event.code === "KeyY") {
    letter = "y";
  }
  if (letter === "y") {
    return "redo";
  }
  if (letter !== "z") {
    return null;
  }
  return event.shiftKey ? "redo" : "undo";
}
