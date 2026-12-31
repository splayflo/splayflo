import type { GenerationInputRef as MediaRef } from "@splayflo/wire";

/** The input a chat attachment was read from: the node and the handle on it. */
export type ChatInputSource = { nodeId: string; handle: string };

/**
 * `label` is the exact text sent with the attachment ("Input 2 — Shaded render
 * (new)"), so encoding never recomputes an earlier turn. `contentKey` is the
 * source's own asset id (images) or `fingerprintText(text)` (text): a change
 * is judged on the source, never on the stored copy. An image's `media` is
 * the stored 2000 px copy.
 */
export type ChatAttachment =
  | {
      kind: "image";
      source: ChatInputSource;
      label: string;
      contentKey: string;
      media: MediaRef;
    }
  | {
      kind: "text";
      source: ChatInputSource;
      label: string;
      contentKey: string;
      text: string;
    }
  | { kind: "removed"; source: ChatInputSource; label: string };

export type ChatUsage = {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
};

export type ChatRequestFacts = {
  modelRef: string;
  operationId: string;
  startedAt: number;
  cacheKey: string;
  caching: "implicit" | "explicit-1h";
};

export type FlowChatUserMessage = {
  id: string;
  number: number;
  createdAt: number;
  role: "user";
  text: string;
  attachments: readonly ChatAttachment[];
};

export type FlowChatReply = {
  id: string;
  number: number;
  createdAt: number;
  role: "assistant";
  replyTo: string;
  text: string;
  status: "complete" | "stopped";
  request: ChatRequestFacts;
  usage?: ChatUsage;
};

export type FlowChatMessage = FlowChatUserMessage | FlowChatReply;

export type NewChatMessage =
  | Omit<FlowChatUserMessage, "number">
  | Omit<FlowChatReply, "number">;

export type FlowChatHistoryRecord = {
  schemaVersion: 1;
  canvasId: string;
  nodeId: string;
  /** A conversation has no selected version. */
  selectedVersionId: null;
  nextVersionNumber: number;
  updatedAt: number;
  /** Newest first, as every history reads. */
  versions: FlowChatMessage[];
};
