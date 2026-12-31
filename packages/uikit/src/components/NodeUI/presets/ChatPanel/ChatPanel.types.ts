import type * as React from "react";

/** One prompt block in a reply, as the panel draws it. */
export type ChatBlockView = {
  /** Null until the node has given the block its id. */
  id: string | null;
  name: string;
  /** Null while the block is not stored yet. */
  revision: number | null;
  complete: boolean;
  body: string;
  /** A living text node on the canvas already holds this block. */
  onCanvas: boolean;
};

export type ChatAssistantSegment =
  | { kind: "text"; text: string }
  | { kind: "block"; block: ChatBlockView };

export type ChatMessageViewModel =
  | {
      id: string;
      role: "user";
      text: string;
      /** Labels of the inputs attached to this message. */
      chips: readonly string[];
      state: "sent" | "no-reply" | "unconfirmed";
      error?: string;
    }
  | {
      id: string;
      role: "assistant";
      segments: readonly ChatAssistantSegment[];
      state: "complete" | "stopped" | "streaming" | "pending";
      reasoning?: string;
    };

export type ChatPanelProps = {
  modelPicker: React.ReactNode;
  settings: React.ReactNode;
  context: React.ReactNode;
  /** The context meter line, or null when there is nothing to show. */
  meter: string | null;
  inputs: readonly { label: string; willSend: boolean }[];
  messages: readonly ChatMessageViewModel[];
  draft: string;
  onDraftChange(text: string): void;
  canSend: boolean;
  modelIssue?: string;
  modelAction?: { label: string; onClick: () => void };
  onRefreshModels?: () => void;
  streaming: boolean;
  onSend(): void;
  onStop(): void;
  onRetry(messageId: string): void;
  onCopy(block: ChatBlockView): void;
  onPutOnCanvas(block: ChatBlockView): void;
  /** Asks before a send that has a catch (the in-place confirm). */
  confirm: { text: string; onConfirm(): void; onCancel(): void } | null;
  /** Why the last send was refused, shown under the message box. */
  refusal: string | null;
  /** Another tab holds the canvas: every control is off. */
  readOnly: boolean;
  /** Focus the message box when the panel mounts, without scrolling anything. */
  autoFocus?: boolean;
};
