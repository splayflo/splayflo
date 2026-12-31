/** Longest heading a gallery tab shows before truncation. */
export const MAX_HEADING_LENGTH = 80;

/** Leading markdown ornament: heading hashes, list bullets, block quotes. */
const ORNAMENT = /^\s*(?:#{1,6}|[-*+]|\d+\.|>)\s+/;

/** A fence opener carries no label text of its own — skip to the next line. */
const FENCE = /^\s*(?:```|~~~)/;

/** `[label](href)` keeps its label only. */
const LINK = /\[([^\]]*)\]\([^)]*\)/g;

/** Unescaped emphasis, code, and strikethrough markers. An escaped marker is
 *  a literal character the author typed, so it survives. */
const INLINE_MARKERS = /(?<!\\)(\*\*|__|~~|[*_`])/g;

/** A backslash escape is dropped once the markers around it are gone. */
const ESCAPES = /\\([\\`*_{}[\]()#+\-.!>~|])/g;

/**
 * The label a text version shows in the gallery index: its first non-empty
 * line, stripped of markdown syntax and capped. Tabs are an index, not a
 * preview — they render as plain text, so the markers have to go here.
 *
 * Returns undefined when there is nothing to show, so the caller can fall back
 * to a timestamp rather than render an empty tab.
 */
export function firstLineHeading(text: string): string | undefined {
  for (const line of text.split("\n")) {
    if (FENCE.test(line)) {
      continue;
    }
    const stripped = line
      .replace(ORNAMENT, "")
      .replace(LINK, "$1")
      .replace(INLINE_MARKERS, "")
      .replace(ESCAPES, "$1")
      .trim();
    if (stripped.length === 0) {
      continue;
    }
    return stripped.length > MAX_HEADING_LENGTH
      ? stripped.slice(0, MAX_HEADING_LENGTH)
      : stripped;
  }
  return undefined;
}
