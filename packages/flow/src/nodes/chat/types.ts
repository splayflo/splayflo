import type { ConversationTurn, SubmissionManifest } from "@splayflo/wire";
import type { MediaRef } from "@/assets/types";
import type {
  ChatAttachment,
  ChatInputSource,
  ChatRequestFacts,
} from "@/chatHistory/types";
import type {
  ResolveDatatypeFn,
  ResolveSourcePayloadFn,
} from "@/nodes/llm/resolveLlmSocketValue/resolveLlmSocketValue";
import type { LlmStreamAdapter } from "@/nodes/llm/types";

export type {
  ChatTextSegment,
  CollectedPromptBlock,
  PromptBlock,
  PromptRevision,
} from "@splayflo/wire";
/** What one wired input of the chat node holds right now. `index` is its fan-in number. */
export type ChatWiredInput =
  | {
      source: ChatInputSource;
      index: number;
      sourceLabel: string;
      kind: "image";
      media: MediaRef;
    }
  | {
      source: ChatInputSource;
      index: number;
      sourceLabel: string;
      kind: "text";
      text: string;
    }
  | {
      source: ChatInputSource;
      index: number;
      sourceLabel: string;
      kind: "empty";
    };

/** An attachment before its image copy exists: the original stands in for `media`. */
export type PlannedAttachment =
  | {
      kind: "image";
      source: ChatInputSource;
      label: string;
      contentKey: string;
      original: MediaRef;
    }
  | Extract<ChatAttachment, { kind: "text" | "removed" }>;

export type PreparedChatImages = {
  attachments: readonly ChatAttachment[];
  /** The 2000 px copies, keyed by each copy's asset id. */
  copies: ReadonlyMap<string, Blob>;
};

export type ChatTurnsResult = {
  turns: readonly ConversationTurn[];
  /** Every image the turns name, in order; one asset may appear under two keys. */
  images: readonly { inputKey: string; media: MediaRef }[];
};

export type ChatSubmission =
  | {
      ok: true;
      body: {
        version: 2;
        manifest: SubmissionManifest;
        files: readonly Blob[];
      };
      facts: ChatRequestFacts;
    }
  | { ok: false; error: string };

export type ChatMeter = {
  /** The last request's input tokens, formatted ("48k"). */
  tokens: string | null;
  /** "41k cached", or null when the last request read nothing from the cache. */
  cached: string | null;
  /** Image attachments in the whole conversation. */
  images: number;
  cache: { kind: "warm"; minutesLeft: number } | { kind: "expired" } | null;
  /** The model's context window; 0 when unknown. */
  contextLength: number;
};

/**
 * A chat node's data. `promptLinks` maps a prompt block id to the text node
 * it went to; it syncs and is written outside canvas undo. `draft` is the
 * message typed and not sent: a local key, kept per device and never synced.
 */
export type ChatNodeData = {
  kind: string;
  name?: string;
  nameCleared?: boolean;
  modelRef: string;
  settings: Readonly<Record<string, string>>;
  contextPrompt: string;
  promptLinks: Readonly<Record<string, string>>;
  draft: string;
};

/** What a new chat card starts with. */
export type ChatNodeState = {
  kind: string;
  modelRef: string;
  settings: Readonly<Record<string, string>>;
  contextPrompt: string;
  promptLinks: Readonly<Record<string, string>>;
};

export type ChatNodeConfig<TKind extends string> = {
  kind: TKind;
  title: string;
  pickerGroup?: string;
  handles: { input: string; context: string; sequence?: string };
  readSharedTurn?(
    canvasId: string,
    nodeId: string,
    signal: AbortSignal,
    messageId?: string
  ): Promise<SharedChatTurn | null>;
  streamAdapter: LlmStreamAdapter;
  resolveSourcePayload: ResolveSourcePayloadFn;
  resolveDatatype?: ResolveDatatypeFn;
  handleDatatypes: Readonly<Record<string, string>>;
  notify(message: string): void;
  /** The Context is Yjs text in the canvas document (Muse); a plain string otherwise. */
  promptFragments?: boolean;
  /** The kind Put on canvas creates. */
  textEditorKind: string;
};

export type SharedChatTurn = {
  turnId: string;
  messageId: string;
  state:
    | "running"
    | "delivered"
    | "complete"
    | "stopped"
    | "failed"
    | "interrupted";
};
