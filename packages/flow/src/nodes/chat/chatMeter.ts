import type { FlowChatMessage } from "@/chatHistory/types";
import { CHAT_CACHE_TTL_MS } from "./constants";
import { formatChatTokens } from "./formatChatTokens";
import type { ChatMeter } from "./types";

const MINUTE_MS = 60_000;

/**
 * Tokens and cache read off the newest reply that holds usage. The 1-hour
 * countdown runs from the newest reply's request, usage or not: every request
 * writes a cache entry ending at its own last message, which the next reads.
 */
export function chatMeter(args: {
  ordered: readonly FlowChatMessage[];
  contextLength: number;
  now: number;
}): ChatMeter {
  const replies = args.ordered.flatMap((message) =>
    message.role === "assistant" ? [message] : []
  );
  const usage = replies.findLast((reply) => reply.usage !== undefined)?.usage;
  const request = replies.at(-1)?.request;
  const endsAt =
    request?.caching === "explicit-1h"
      ? request.startedAt + CHAT_CACHE_TTL_MS
      : undefined;
  return {
    tokens:
      usage?.inputTokens === undefined
        ? null
        : formatChatTokens(usage.inputTokens),
    cached: usage?.cacheReadTokens
      ? `${formatChatTokens(usage.cacheReadTokens)} cached`
      : null,
    images: args.ordered.reduce(
      (count, message) =>
        message.role === "user"
          ? count +
            message.attachments.filter(({ kind }) => kind === "image").length
          : count,
      0
    ),
    cache:
      endsAt === undefined
        ? null
        : args.now < endsAt
          ? {
              kind: "warm",
              minutesLeft: Math.ceil((endsAt - args.now) / MINUTE_MS),
            }
          : { kind: "expired" },
    contextLength: args.contextLength,
  };
}
