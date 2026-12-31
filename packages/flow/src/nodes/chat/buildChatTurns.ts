import type { ConversationPart, ConversationTurn } from "@splayflo/wire";
import type { MediaRef } from "@/assets/types";
import type { FlowChatMessage } from "@/chatHistory/types";
import type { ChatTurnsResult } from "./types";

/** The ordered messages up to and including `upTo` (a user message id), as wire turns. */
export function buildChatTurns(
  ordered: readonly FlowChatMessage[],
  upTo: string
): ChatTurnsResult {
  const end = ordered.findIndex((message) => message.id === upTo);
  const turns: ConversationTurn[] = [];
  const images: { inputKey: string; media: MediaRef }[] = [];
  for (const message of ordered.slice(0, end + 1)) {
    if (message.role === "assistant") {
      turns.push({ role: "assistant", text: message.text });
      continue;
    }
    const parts: ConversationPart[] =
      message.text.trim() === "" ? [] : [{ kind: "text", text: message.text }];
    for (const [index, attachment] of message.attachments.entries()) {
      if (attachment.kind === "text") {
        parts.push({
          kind: "text",
          text: `${attachment.label}\n${attachment.text}`,
        });
        continue;
      }
      parts.push({ kind: "text", text: attachment.label });
      if (attachment.kind === "image") {
        const inputKey = `chat:${message.id}:${index}`;
        parts.push({ kind: "image", inputKey });
        images.push({ inputKey, media: attachment.media });
      }
    }
    turns.push({ role: "user", parts });
  }
  return { turns, images };
}
