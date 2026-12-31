import type { ConversationCaching, HostId } from "@splayflo/models";
import type { ImagePart, ModelMessage, TextPart } from "ai";
import type { JoinedTurn } from "./joinConversationTurns";
import type { CheckedImage } from "./types";

const ONE_HOUR_MARKER = {
  anthropic: { cacheControl: { type: "ephemeral", ttl: "1h" } },
} satisfies ModelMessage["providerOptions"];

/**
 * A conversation as AI SDK messages. With explicit caching on the direct
 * Claude API, the system message, the previous request's last message and the
 * last message carry one-hour markers: the second reads exactly what the
 * previous request wrote, so a turn with many images cannot push it past
 * Claude's 20-position lookback.
 */
export function encodeConversationMessages(args: {
  turns: readonly JoinedTurn[];
  images: ReadonlyMap<string, CheckedImage>;
  system: string;
  caching: ConversationCaching;
  host: HostId;
}): ModelMessage[] {
  const first = args.turns[0];
  if (!first) {
    throw new Error("A user task is required");
  }
  if (first.role !== "user") {
    throw new Error("A conversation must start with a user turn");
  }
  if (args.caching.kind === "explicit" && args.host !== "anthropic") {
    throw new Error(
      "Text binding cannot express explicit caching on this host"
    );
  }
  const messages: ModelMessage[] = [];
  if (args.system.trim()) {
    messages.push({ role: "system", content: args.system });
  }
  for (const turn of args.turns) {
    if (turn.role === "assistant") {
      messages.push({ role: "assistant", content: turn.text });
      continue;
    }
    const content: (TextPart | ImagePart)[] = turn.parts.map((part) => {
      if (part.kind === "text") {
        return { type: "text", text: part.text };
      }
      const image = args.images.get(part.inputKey);
      if (!image) {
        throw new Error("Assigned image is missing");
      }
      return { type: "image", image: image.dataUrl, mediaType: image.mime };
    });
    messages.push({ role: "user", content });
  }
  if (args.caching.kind === "explicit") {
    const marked = new Set<number>([messages.length - 1]);
    if (messages[0]?.role === "system") {
      marked.add(0);
    }
    const previous = messages.length - 3;
    if (previous >= 0 && messages[previous]?.role === "user") {
      marked.add(previous);
    }
    for (const index of marked) {
      const message = messages[index];
      if (message) {
        messages[index] = { ...message, providerOptions: ONE_HOUR_MARKER };
      }
    }
  }
  return messages;
}
