import { NAME_MAX_CHARS, NAME_STOP_WORDS } from "./constants";

const STOP_WORDS = new Set<string>(NAME_STOP_WORDS);

function titleCase(raw: string): string {
  const words = raw.split(/\s+/).filter((word) => word !== "");
  return words
    .map((word, index) => {
      if (word.length >= 2 && word === word.toUpperCase()) {
        return word;
      }
      const lower = word.toLowerCase();
      const isEdge = index === 0 || index === words.length - 1;
      if (!isEdge && STOP_WORDS.has(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

/**
 * A hard slice at the cap leaves a dangling partial word ("Telegram Personal AI
 * Assistant L"). Drop it, unless the first word alone is over the cap — then a
 * truncated word is all there is to keep.
 */
function capToWordBoundary(raw: string): string {
  if (raw.length <= NAME_MAX_CHARS) {
    return raw.trim();
  }
  const sliced = raw.slice(0, NAME_MAX_CHARS);
  if (raw.charAt(NAME_MAX_CHARS) === " ") {
    return sliced.trim();
  }
  const lastSpace = sliced.lastIndexOf(" ");
  return lastSpace > 0 ? sliced.slice(0, lastSpace).trim() : sliced.trim();
}

/**
 * The mock provider always answers with `[mock] echo\n\nfiller`, so taking the
 * first line is what keeps naming working in the mode used for every browser
 * check. It also strips a real model's preamble.
 */
export function sanitizeNodeName(raw: string): string | null {
  const firstLine = raw
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line !== "");
  if (firstLine === undefined) {
    return null;
  }
  const unquoted = firstLine.replace(/^["'`]+|["'`]+$/g, "");
  const unpunctuated = unquoted.replace(/[.,;:!?]+$/, "");
  const collapsed = unpunctuated.replace(/[^\p{L}\p{N}\s]+/gu, " ").trim();
  if (collapsed === "") {
    return null;
  }
  const cased = titleCase(collapsed);
  const capped = capToWordBoundary(cased);
  return capped === "" ? null : capped;
}
