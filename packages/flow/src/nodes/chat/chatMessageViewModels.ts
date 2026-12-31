import type {
  ChatAssistantSegment,
  ChatMessageViewModel,
} from "@splayflo/uikit";
import type { FlowChatMessage, FlowChatReply } from "@/chatHistory/types";
import type { ChatStream } from "@/stores/flowChatStreams";
import { collectPromptBlocks } from "./collectPromptBlocks";
import { parsePromptBlocks } from "./parsePromptBlocks";

/** The stored revision numbers of each block a message wrote, in the order it wrote them. */
function revisionsByMessage(
  ordered: readonly FlowChatMessage[]
): Map<string, number[]> {
  const revisions = new Map<string, number[]>();
  for (const block of collectPromptBlocks(ordered)) {
    for (const revision of block.revisions) {
      const key = JSON.stringify([block.id, revision.messageId]);
      revisions.set(key, [...(revisions.get(key) ?? []), revision.revision]);
    }
  }
  return revisions;
}

function segmentsOf(
  text: string,
  streaming: boolean,
  onCanvas: ReadonlySet<string>,
  revisionOf: (blockId: string) => number | null
): ChatAssistantSegment[] {
  return parsePromptBlocks(text, { streaming }).map((segment) =>
    segment.kind === "text"
      ? { kind: "text", text: segment.text }
      : {
          kind: "block",
          block: {
            id: segment.block.id,
            name: segment.block.name,
            revision:
              !streaming && segment.block.complete && segment.block.id !== null
                ? revisionOf(segment.block.id)
                : null,
            complete: segment.block.complete,
            body: segment.block.body,
            onCanvas:
              segment.block.id !== null && onCanvas.has(segment.block.id),
          },
        }
  );
}

function replyView(
  reply: FlowChatReply,
  onCanvas: ReadonlySet<string>,
  revisions: Map<string, number[]>
): ChatMessageViewModel {
  // A block written twice in one reply takes its revisions in order.
  const taken = new Map<string, number>();
  const revisionOf = (blockId: string): number | null => {
    const key = JSON.stringify([blockId, reply.id]);
    const index = taken.get(key) ?? 0;
    taken.set(key, index + 1);
    return revisions.get(key)?.[index] ?? null;
  };
  return {
    id: reply.id,
    role: "assistant",
    segments: segmentsOf(reply.text, false, onCanvas, revisionOf),
    state: reply.status,
  };
}

/**
 * What the panel draws, oldest first. A user message with no reply reads
 * "No reply" unless its reply is the one streaming in this tab, which sits
 * right after the message and its replies. `links` holds the ids of the
 * blocks whose text node is on the canvas.
 */
export function chatMessageViewModels(
  ordered: readonly FlowChatMessage[],
  streaming: ChatStream | null,
  failures: ReadonlyMap<string, string>,
  links: ReadonlySet<string>,
  shared?: { messageId: string; state: string } | null,
  checking = false
): readonly ChatMessageViewModel[] {
  const answered = new Set(
    ordered.flatMap((message) =>
      message.role === "assistant" ? [message.replyTo] : []
    )
  );
  const revisions = revisionsByMessage(ordered);
  const streamingView = (stream: ChatStream): ChatMessageViewModel => ({
    id: `streaming:${stream.replyTo}`,
    role: "assistant",
    segments: segmentsOf(stream.text, true, links, () => null),
    state: "streaming",
    ...(stream.reasoning === "" ? {} : { reasoning: stream.reasoning }),
  });

  const views: ChatMessageViewModel[] = [];
  let pendingStream: ChatMessageViewModel | null = null;
  for (const message of ordered) {
    if (message.role === "user") {
      if (pendingStream !== null) {
        views.push(pendingStream);
        pendingStream = null;
      }
      const isStreaming = streaming?.replyTo === message.id;
      const delegated = shared?.messageId === message.id ? shared.state : null;
      const uncertain =
        !(isStreaming || answered.has(message.id)) &&
        (delegated === "complete" || delegated === "interrupted");
      const noReply = !(
        checking ||
        answered.has(message.id) ||
        isStreaming ||
        delegated === "running" ||
        delegated === "delivered"
      );
      const error = failures.get(message.id);
      views.push({
        id: message.id,
        role: "user",
        text: message.text,
        chips: message.attachments.map(({ label }) => label),
        state: uncertain ? "unconfirmed" : noReply ? "no-reply" : "sent",
        ...(noReply && error !== undefined ? { error } : {}),
      });
      if (isStreaming && streaming !== null) {
        pendingStream = streamingView(streaming);
      } else if (delegated === "running") {
        pendingStream = {
          id: `pending:${message.id}`,
          role: "assistant",
          segments: [],
          state: "pending",
        };
      }
      continue;
    }
    views.push(replyView(message, links, revisions));
  }
  if (pendingStream !== null) {
    views.push(pendingStream);
  }
  return views;
}
