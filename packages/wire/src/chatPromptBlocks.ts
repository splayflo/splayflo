export const PROMPT_BLOCK_FENCE = "```";
export const PROMPT_BLOCK_LANGUAGE = "prompt";
export const DEFAULT_PROMPT_BLOCK_NAME = "Untitled prompt";
export type PromptBlock = {
  /** `null` until the app writes an id into the fence. */
  id: string | null;
  name: string;
  body: string;
  /** `false` only for a block still streaming in, with no closing fence yet. */
  complete: boolean;
};

export type ChatTextSegment =
  | { kind: "text"; text: string }
  | { kind: "block"; block: PromptBlock; raw: string };

export type PromptRevision = {
  revision: number;
  messageId: string;
  name: string;
  body: string;
};

export type CollectedPromptBlock = {
  id: string;
  revisions: readonly PromptRevision[];
};

type Line = {
  /** Offset of the first character. */
  start: number;
  /** Offset just past the line end, so `text.slice(start, end)` is the raw line. */
  end: number;
  /** The line without its `\n` or `\r\n`. */
  content: string;
};

const ATTRIBUTE = /([A-Za-z][A-Za-z0-9_-]*)="([^"]*)"/g;
const OPENING_ATTRIBUTES = new RegExp(
  `^${PROMPT_BLOCK_FENCE}${PROMPT_BLOCK_LANGUAGE}((?: [A-Za-z][A-Za-z0-9_-]*="[^"]*")*)$`
);

function splitLines(text: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  while (start < text.length) {
    const newline = text.indexOf("\n", start);
    const end = newline === -1 ? text.length : newline + 1;
    let contentEnd = newline === -1 ? text.length : newline;
    if (newline !== -1 && text[contentEnd - 1] === "\r") {
      contentEnd -= 1;
    }
    lines.push({ start, end, content: text.slice(start, contentEnd) });
    start = end;
  }
  return lines;
}

/** The attributes of an opening fence line, or `null` when the line is not one. */
function readOpening(content: string): Map<string, string> | null {
  const match = OPENING_ATTRIBUTES.exec(content);
  if (!match) {
    return null;
  }
  const attributes = new Map<string, string>();
  for (const attribute of (match[1] ?? "").matchAll(ATTRIBUTE)) {
    const [, key, value] = attribute;
    if (key !== undefined && value !== undefined && !attributes.has(key)) {
      attributes.set(key, value);
    }
  }
  return attributes;
}

function stripLineEnd(value: string): string {
  if (value.endsWith("\r\n")) {
    return value.slice(0, -2);
  }
  return value.endsWith("\n") ? value.slice(0, -1) : value;
}

/**
 * Splits a reply into text and prompt blocks. Joining every segment's `text`
 * or `raw` gives back the input exactly. A block that never closes is
 * incomplete while the reply streams and plain text once it has finished.
 */
export function parsePromptBlocks(
  text: string,
  options: { streaming: boolean }
): readonly ChatTextSegment[] {
  const lines = splitLines(text);
  const segments: ChatTextSegment[] = [];
  let textStart = 0;

  const flushText = (until: number) => {
    if (until > textStart) {
      segments.push({ kind: "text", text: text.slice(textStart, until) });
    }
  };

  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    const attributes = line ? readOpening(line.content) : null;
    if (!(line && attributes)) {
      index += 1;
      continue;
    }
    const closeIndex = lines.findIndex(
      (candidate, candidateIndex) =>
        candidateIndex > index && candidate.content === PROMPT_BLOCK_FENCE
    );
    const close = closeIndex === -1 ? undefined : lines[closeIndex];
    if (closeIndex === -1 && !options.streaming) {
      // No later line can close a block either, so the rest stays text.
      break;
    }
    flushText(line.start);
    const blockEnd = close ? close.end : text.length;
    const bodyEnd = close ? close.start : text.length;
    segments.push({
      kind: "block",
      raw: text.slice(line.start, blockEnd),
      block: {
        id: attributes.get("id") ?? null,
        name: attributes.get("name") ?? DEFAULT_PROMPT_BLOCK_NAME,
        body: close
          ? stripLineEnd(text.slice(line.end, bodyEnd))
          : text.slice(line.end),
        complete: close !== undefined,
      },
    });
    textStart = blockEnd;
    index = closeIndex === -1 ? lines.length : closeIndex + 1;
  }
  flushText(text.length);
  return segments;
}

/**
 * Every prompt block of the stored replies, in the order each id first
 * appears. A later reply writing the same id is the block's next revision.
 * Blocks without an id and user messages are never read.
 */
export function collectPromptBlocks(
  ordered: readonly { id: string; role: string; text: string }[]
): readonly CollectedPromptBlock[] {
  const revisionsById = new Map<string, PromptRevision[]>();
  for (const message of ordered) {
    if (message.role !== "assistant") {
      continue;
    }
    for (const segment of parsePromptBlocks(message.text, {
      streaming: false,
    })) {
      if (
        segment.kind !== "block" ||
        !segment.block.complete ||
        segment.block.id === null
      ) {
        continue;
      }
      const revisions = revisionsById.get(segment.block.id) ?? [];
      revisions.push({
        revision: revisions.length + 1,
        messageId: message.id,
        name: segment.block.name,
        body: segment.block.body,
      });
      revisionsById.set(segment.block.id, revisions);
    }
  }
  return [...revisionsById].map(([id, revisions]) => ({ id, revisions }));
}
