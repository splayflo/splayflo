/**
 * Extensions that name a plain text file. Checked on their own because
 * browsers often report an empty mime type for `.md`.
 */
export const TEXT_FILE_EXTENSIONS: readonly string[] = [
  ".md",
  ".markdown",
  ".txt",
];

/** Mime types that name a plain text file, whatever the extension. */
export const TEXT_FILE_MIMES: readonly string[] = [
  "text/plain",
  "text/markdown",
];

/**
 * `accept` for the text file input. A hint, never a gate — the dialog can
 * switch to "All Files", so the caller still checks with `isTextFile`.
 */
export const TEXT_FILE_ACCEPT: string = [
  ...TEXT_FILE_MIMES,
  ...TEXT_FILE_EXTENSIONS,
].join(",");

/**
 * Largest text file a text editor loads. Measured on 2026-09-18 by pasting
 * generated Markdown into a muse text editor (dev build, React StrictMode) and
 * typing single characters. At 250 KB the paste settled in 0.4–0.45 s, a keystroke
 * took 58–82 ms to the next frame, and popping or collapsing the editor, which
 * rebuilds it, blocked for 0.5–0.6 s. At 500 KB a keystroke took ~100 ms and
 * the first one 235 ms, so the limit stops at 250 KB. What is left is the
 * editor, not the read: each keystroke serializes the whole document, and a
 * load renders all of it.
 */
export const MAX_IMPORTED_TEXT_BYTES = 250 * 1024;
