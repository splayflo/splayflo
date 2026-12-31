import type { ChatAttachment, FlowChatMessage } from "@/chatHistory/types";
import { formatInputLabel } from "@/nodes/llm/formatInputLabel/formatInputLabel";
import { fingerprintText } from "@/utils/fingerprintText";
import type { ChatWiredInput, PlannedAttachment } from "./types";

type Seen = {
  attachment: ChatAttachment;
  /** 1-based position of its message among the user messages. */
  messageNumber: number;
};

const SEEN_LABEL =
  /^Input (\d+)(?: — (.*))? \((?:new|changed since message \d+)\)$/s;

function identity(source: { nodeId: string; handle: string }): string {
  return JSON.stringify([source.nodeId, source.handle]);
}

/** The last attachment per input across the user messages, oldest first. */
function lastSeen(ordered: readonly FlowChatMessage[]): Map<string, Seen> {
  const seen = new Map<string, Seen>();
  let messageNumber = 0;
  for (const message of ordered) {
    if (message.role === "user") {
      messageNumber += 1;
      for (const attachment of message.attachments) {
        seen.set(identity(attachment.source), { attachment, messageNumber });
      }
    }
  }
  return seen;
}

function removedNote(
  source: { nodeId: string; handle: string },
  index: number,
  sourceLabel: string
): PlannedAttachment {
  return {
    kind: "removed",
    source,
    label:
      sourceLabel === ""
        ? `${formatInputLabel(index, "")} was removed`
        : `Input '${sourceLabel}' was removed`,
  };
}

/**
 * What the next message carries: new and changed inputs with their labels, and
 * one note per input that left. An input's identity is its node and handle;
 * the conversation has seen of it whatever its last attachment holds.
 */
export function planChatAttachments(
  wired: readonly ChatWiredInput[],
  ordered: readonly FlowChatMessage[]
): readonly PlannedAttachment[] {
  const seen = lastSeen(ordered);
  const wiredIdentities = new Set(wired.map(({ source }) => identity(source)));
  const planned: PlannedAttachment[] = [];

  for (const input of wired) {
    const last = seen.get(identity(input.source));
    const lastIsLive = last !== undefined && last.attachment.kind !== "removed";
    if (input.kind === "empty") {
      if (lastIsLive) {
        planned.push(removedNote(input.source, input.index, input.sourceLabel));
      }
      continue;
    }
    const contentKey =
      input.kind === "image"
        ? input.media.assetId
        : fingerprintText(input.text);
    let suffix = " (new)";
    if (last !== undefined && last.attachment.kind !== "removed") {
      if (last.attachment.contentKey === contentKey) {
        continue;
      }
      suffix = ` (changed since message ${last.messageNumber})`;
    }
    const label = `${formatInputLabel(input.index, input.sourceLabel)}${suffix}`;
    planned.push(
      input.kind === "image"
        ? {
            kind: "image",
            source: input.source,
            label,
            contentKey,
            original: input.media,
          }
        : {
            kind: "text",
            source: input.source,
            label,
            contentKey,
            text: input.text,
          }
    );
  }

  for (const [key, { attachment }] of seen) {
    if (attachment.kind === "removed" || wiredIdentities.has(key)) {
      continue;
    }
    const parts = SEEN_LABEL.exec(attachment.label);
    planned.push(
      removedNote(attachment.source, Number(parts?.[1] ?? 0), parts?.[2] ?? "")
    );
  }
  return planned;
}
