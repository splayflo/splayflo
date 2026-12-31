import type { TextRequest } from "@/core/llm/types";

const MAX_ECHO_CHARS = 80;

function collapse(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function fromMessages(req: TextRequest): string {
  const parts: string[] = [];
  for (const message of req.messages ?? []) {
    if (message.role !== "user") {
      continue;
    }
    if (typeof message.content === "string") {
      parts.push(message.content);
      continue;
    }
    for (const piece of message.content) {
      if (piece.type === "text") {
        parts.push(piece.text);
      }
    }
  }
  return parts.join(" ");
}

/**
 * A truncated echo of the caller's prompt, so a test can correlate input to
 * output without depending on the filler wording. Never randomised.
 */
export function mockPromptEcho(req: TextRequest): string {
  const direct = typeof req.prompt === "string" ? collapse(req.prompt) : "";
  const source = direct === "" ? collapse(fromMessages(req)) : direct;
  if (source === "") {
    return "(no prompt)";
  }
  return source.slice(0, MAX_ECHO_CHARS);
}
