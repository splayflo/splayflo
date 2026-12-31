import type { ModelMessage } from "ai";
import type { TokenUsage } from "@/core/llm/types";
import { mockSeededFiller } from "./mockSeededFiller";

const MAX_ECHO_CHARS = 80;
const BLOCK_ID = /```prompt[^\n]*\bid="([^"]+)"/g;
const NUMBER_WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
const PROMPT_COUNT =
  /\b([1-9]\d?|two|three|four|five|six|seven|eight|nine|ten)\s+(?:image\s+)?prompts\b/i;
// A full replacement makes a targeted mock revision reproducible.
const NAMED_REVISION =
  /^(?:please\s+)?(?:revise|update|rewrite|edit)\s+([^:\n]+):\s*(\S[\s\S]*)$/i;
const BLOCK_OPEN = /^```prompt\b([^\r\n]*)/gm;

function namedRevision(
  request: string,
  replies: readonly ModelMessage[]
): string | undefined {
  const match = NAMED_REVISION.exec(request.trim());
  const name = match?.[1]?.trim();
  const body = match?.[2]?.trim();
  if (!(name && body)) {
    return undefined;
  }
  const labels = new Map<string, string>();
  for (const message of replies) {
    for (const block of textOf(message).matchAll(BLOCK_OPEN)) {
      const attrs = block[1] ?? "";
      const id = /\bid="([^"]+)"/.exec(attrs)?.[1];
      const label = /\bname="([^"]+)"/.exec(attrs)?.[1];
      if (id && label) {
        labels.set(id, label);
      }
    }
  }
  const targets = [...labels].filter(
    ([, label]) => label.toLowerCase() === name.toLowerCase()
  );
  const target = targets[0];
  if (targets.length !== 1 || !target) {
    return `The conversation needs exactly one prompt named "${name}" to revise it.`;
  }
  const [id, label] = target;
  return `\`\`\`prompt id="${id}" name="${label}"\n${body}\n\`\`\``;
}

function textOf(message: ModelMessage): string {
  if (typeof message.content === "string") {
    return message.content;
  }
  return message.content
    .map((part) => (part.type === "text" ? part.text : ""))
    .join(" ");
}

/** An explicit request such as "Write 3 prompts: Cloud, Billows, Oil paint".
 * Names are optional, so a short request can also exercise the full sequence. */
function sequenceNames(request: string): string[] {
  const match = PROMPT_COUNT.exec(request);
  const token = match?.[1]?.toLowerCase();
  if (!(token && match)) {
    return [];
  }
  const count = Number(token) || NUMBER_WORDS.indexOf(token);
  if (count < 2) {
    return [];
  }
  const rest = request.slice(match.index + match[0].length).trim();
  const names = rest.startsWith(":")
    ? rest
        .slice(1)
        .replace(/[.!?]\s*$/, "")
        .split(/[,;\n]/)
        .map((name) => name.trim())
        .filter(Boolean)
    : [];
  return Array.from({ length: count }, (_, index) => {
    const name = names.length === count ? names[index] : undefined;
    return name ? name.replace(/"/g, "'") : `Step ${index + 1}`;
  });
}

/**
 * The mock's reply to a conversation: an echo of the last user message and
 * one prompt block, or several when a count is requested. "Revise NAME: TEXT"
 * replaces that block's text by id. Ordinary replies
 * open a new block on even turns and revise the newest on odd turns.
 * The usage is fake (the mock banner says so) but whole and nonzero.
 */
export function mockConversationReply(messages: readonly ModelMessage[]): {
  text: string;
  usage: TokenUsage;
} {
  const replies = messages.filter((message) => message.role === "assistant");
  const turn = replies.length;
  const lastUser = messages.filter((message) => message.role === "user").at(-1);
  const request =
    typeof lastUser?.content === "string"
      ? lastUser.content
      : (lastUser?.content.find((part) => part.type === "text")?.text ?? "");
  const echo = (lastUser ? textOf(lastUser) : "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_ECHO_CHARS);
  const ids = replies.flatMap((message) =>
    [...textOf(message).matchAll(BLOCK_ID)].map((match) => match[1] ?? "")
  );
  const revised = turn % 2 === 1 ? ids.at(-1) : undefined;
  const name = `name="Mock prompt ${turn + 1}"`;
  const fence = revised ? `id="${revised}" ${name}` : name;
  const revision = namedRevision(request, replies);
  const names = revision ? [] : sequenceNames(request);
  const blocks =
    names.length > 0
      ? names
          .map(
            (label, index) =>
              `\`\`\`prompt name="${label}"\n${label}. ${mockSeededFiller(turn + index + 1)}\n\`\`\``
          )
          .join("\n\n")
      : (revision ??
        `\`\`\`prompt ${fence}\n${mockSeededFiller(turn + 1)}\n\`\`\``);
  const text = `[mock] ${echo || "(no prompt)"}\n\n${blocks}\n`;
  const characters = messages.reduce(
    (sum, message) => sum + textOf(message).length,
    0
  );
  const inputTokens = Math.max(1, Math.ceil(characters / 4));
  const cacheReadTokens = turn > 0 ? Math.floor(inputTokens * 0.8) : 0;
  const outputTokens = Math.max(1, Math.ceil(text.length / 4));
  return {
    text,
    usage: {
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      cacheReadTokens,
      cacheWriteTokens: Math.max(1, inputTokens - cacheReadTokens),
    },
  };
}
