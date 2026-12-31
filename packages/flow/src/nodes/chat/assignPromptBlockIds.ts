import { PROMPT_BLOCK_FENCE, PROMPT_BLOCK_LANGUAGE } from "./constants";
import { parsePromptBlocks } from "./parsePromptBlocks";

const OPENING_PREFIX = `${PROMPT_BLOCK_FENCE}${PROMPT_BLOCK_LANGUAGE}`;
const ATTRIBUTE_TOKEN = / ([A-Za-z][A-Za-z0-9_-]*)="[^"]*"/g;
const MAX_MINT_TRIES = 10;

/** The first line of a block's raw text with `id` written as its first attribute. */
function withId(raw: string, id: string): string {
  const newline = raw.indexOf("\n");
  const firstLineEnd = newline === -1 ? raw.length : newline;
  const firstLine = raw.slice(0, firstLineEnd);
  const crSize = firstLine.endsWith("\r") ? 1 : 0;
  const fence = firstLine.slice(0, firstLine.length - crSize);
  // Drop only the tokens keyed `id`; every other token stays byte for byte.
  const attributes = fence
    .slice(OPENING_PREFIX.length)
    .replace(ATTRIBUTE_TOKEN, (token, key) => (key === "id" ? "" : token));
  return `${OPENING_PREFIX} id="${id}"${attributes}${firstLine.slice(fence.length)}${raw.slice(firstLineEnd)}`;
}

/**
 * Gives every complete block without a known id a new one, written into its
 * fence as the first attribute. A known id is kept; an id nobody has seen is
 * treated as new. A minted id is never one already in use. Nothing else in
 * the text changes.
 */
export function assignPromptBlockIds(
  text: string,
  knownIds: ReadonlySet<string>,
  mint: () => string
): string {
  const used = new Set(knownIds);
  const mintUnused = (): string => {
    for (let attempt = 0; attempt < MAX_MINT_TRIES; attempt += 1) {
      const id = mint();
      if (!used.has(id)) {
        used.add(id);
        return id;
      }
    }
    throw new Error(
      `mint returned an id already in use ${MAX_MINT_TRIES} times in a row`
    );
  };
  return parsePromptBlocks(text, { streaming: false })
    .map((segment) => {
      if (segment.kind === "text") {
        return segment.text;
      }
      const { id, complete } = segment.block;
      if (!complete || (id !== null && knownIds.has(id))) {
        return segment.raw;
      }
      return withId(segment.raw, mintUnused());
    })
    .join("");
}
