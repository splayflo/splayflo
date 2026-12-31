import { isRecord } from "@/utils/isRecord";

export type DecodedPart =
  | { type: "text"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "error"; message: string }
  | {
      type: "usage";
      inputTokens?: number;
      outputTokens?: number;
      cacheReadTokens?: number;
      cacheWriteTokens?: number;
    };

function count(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function parseLine(line: string): DecodedPart | null {
  const trimmed = line.trim();
  if (trimmed === "") {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || typeof parsed.type !== "string") {
    return null;
  }
  if (parsed.type === "text" && typeof parsed.text === "string") {
    return { type: "text", text: parsed.text };
  }
  if (parsed.type === "reasoning" && typeof parsed.text === "string") {
    return { type: "reasoning", text: parsed.text };
  }
  if (parsed.type === "error" && typeof parsed.message === "string") {
    return { type: "error", message: parsed.message };
  }
  if (parsed.type === "usage") {
    const input = count(parsed.inputTokens);
    const output = count(parsed.outputTokens);
    const cacheRead = count(parsed.cacheReadTokens);
    const cacheWrite = count(parsed.cacheWriteTokens);
    return {
      type: "usage",
      ...(input === undefined ? {} : { inputTokens: input }),
      ...(output === undefined ? {} : { outputTokens: output }),
      ...(cacheRead === undefined ? {} : { cacheReadTokens: cacheRead }),
      ...(cacheWrite === undefined ? {} : { cacheWriteTokens: cacheWrite }),
    };
  }
  return null;
}

/**
 * Splits an NDJSON byte stream into typed parts. Holds a trailing partial
 * line until the next chunk (or `finish`) completes it.
 */
export function createStreamPartDecoder(): {
  push(chunk: string): readonly DecodedPart[];
  finish(): readonly DecodedPart[];
} {
  let pending = "";

  const takeCompleteLines = (
    buffer: string
  ): {
    parts: DecodedPart[];
    rest: string;
  } => {
    const parts: DecodedPart[] = [];
    let rest = buffer;
    for (;;) {
      const newline = rest.indexOf("\n");
      if (newline === -1) {
        return { parts, rest };
      }
      const parsed = parseLine(rest.slice(0, newline));
      if (parsed) {
        parts.push(parsed);
      }
      rest = rest.slice(newline + 1);
    }
  };

  return {
    push(chunk: string): readonly DecodedPart[] {
      const { parts, rest } = takeCompleteLines(pending + chunk);
      pending = rest;
      return parts;
    },
    finish(): readonly DecodedPart[] {
      const leftover = parseLine(pending);
      pending = "";
      return leftover ? [leftover] : [];
    },
  };
}
