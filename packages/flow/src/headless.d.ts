import type { ModelSummary } from "@splayflo/models";
import type {
  ChatRequestFacts,
  ChatUsage,
  NewChatMessage,
} from "./chatHistory/types";
import type { RoutingModel } from "@splayflo/models/contracts/types";
import type { SyncHistoryRecord } from "@splayflo/sync";
import type { GenerationInputRef, SubmissionManifest } from "@splayflo/wire";
import type * as Y from "yjs";
export declare function clearNanoBananaBackground(
  data: Record<string, unknown>,
  nextModelRef: string
): {
  settings: Record<string, unknown>;
  settingIntent: {
    version: 1;
    explicitKeys: {
      text: readonly string[];
      image: readonly string[];
      video: readonly string[];
      audio?: readonly string[];
    };
  };
} | null;
export declare function planAudioSettings(
  model: RoutingModel,
  data: Record<string, unknown>,
  fallback: string,
  wired: boolean
): {
  prompt: string;
  settings: SubmissionManifest["settings"];
  issues: string[];
} | null;
export declare function readCardSetting(
  kind: string,
  key: string,
  data: Record<string, unknown>
):
  | { kind: "value"; value: unknown }
  | { kind: "invalid" }
  | { kind: "generic" };
export declare function planOutputRemoval(
  versions: readonly { id: string }[],
  selected: string | null,
  version: string
): { selectedVersionId: string | null } | null;
type SelectSource = { sourceNodeId: string; sourceHandle: string | null };
export declare function planSelectChoices(args: {
  source: SelectSource;
  parent?: SelectSource;
  sourceKind: string;
  sourceData: Record<string, unknown>;
  history: unknown;
  scalar?: GenerationInputRef;
  data: Record<string, unknown>;
}): ReadonlyArray<
  SelectSource & {
    socketKey: string;
    item: {
      versionId: string;
      index: number;
      createdAt: number;
      datatype: "image";
      payload: Extract<GenerationInputRef, { kind: "image" }>;
    };
  }
>;
export declare function readSavedSelectPicks(
  data: unknown
): ReturnType<typeof planSelectChoices>;
export declare function readComposeLayer(value: unknown): object | undefined;
export type SequenceFrame = Extract<GenerationInputRef, { kind: "image" }>;
export type SequenceRow =
  | {
      kind: "prompt";
      key: string;
      label: string;
      order: number;
      prompt: string;
    }
  | {
      kind: "pair";
      key: string;
      label: string;
      order: number;
      first: SequenceFrame;
      last: SequenceFrame;
      prompt?: string;
    };
export type SequenceAction =
  | { key: string; recipe: "current" }
  | { recipe: "missing" };
export type FrozenCard = Extract<PreparedCard, { kind: "ready" }>["frozen"];
export type SequenceImage = {
  datatype: string;
  index: number;
  versionId: string;
  createdAt: number;
  payload: SequenceFrame;
};
export declare function graphSequenceRows(args: {
  kind: "chat" | "pairNeighbors";
  source: string;
  node: string;
  mode: unknown;
  overrides: unknown;
  history: unknown;
  images: readonly SequenceImage[];
}): { rows: readonly SequenceRow[]; error?: string };
export declare function graphSequenceChildren(
  rows: readonly SequenceRow[],
  count: number,
  history: unknown,
  resolve: (row: SequenceRow) => FrozenCard | string,
  action?: SequenceAction
):
  | { ok: false; error: string }
  | {
      ok: true;
      children: {
        frozen: FrozenCard;
        sequence: import("@splayflo/wire").GenerationSequenceTag;
      }[];
    };
export declare function pairInventory(
  inventory: {
    connections: readonly import("@splayflo/models/contracts/types").InventoryConnection[];
    images: ReadonlyMap<string, GenerationInputRef>;
    videos: ReadonlyMap<string, GenerationInputRef>;
  },
  pair?: Extract<SequenceRow, { kind: "pair" }>
): typeof inventory;
export type ClipboardContents = {
  nodes: { id: string }[];
  edges: { id: string }[];
};
type Point = { x: number; y: number };
export type ClipboardCanvas = {
  doc: Y.Doc;
  canvasId: string;
  history(
    kind: "llm" | "text",
    id: string
  ): { kind: string; record?: SyncHistoryRecord };
  saveGraph(at: number, ids: string[]): boolean;
  saveHistory(
    kind: "llm" | "text",
    id: string,
    record: SyncHistoryRecord
  ): boolean;
  readPrompt(fragment: Y.XmlFragment): string;
  writePrompt(fragment: Y.XmlFragment, text: string): void;
};
export type ClipboardCatalog = {
  cards: readonly {
    kind: string;
    inputs: { handle: string }[];
    width?: number;
    height?: number;
    sizeHint: { width: number; height: number };
    localKeys: string[];
    fragments: string[];
  }[];
  targetHandleAliases: Readonly<
    Record<string, string | Readonly<Record<string, string>>>
  >;
  removedSourceHandles: readonly string[];
  connects(
    source: string | undefined,
    handle: string | null | undefined,
    target: string | undefined,
    input: string | null | undefined,
    data?: Record<string, unknown>
  ): boolean;
};
export declare function readClipboard(value: unknown): ClipboardContents | null;
export declare function copyCanvasSelection(
  ctx: ClipboardCanvas,
  catalog: ClipboardCatalog,
  ids: string[]
): ClipboardContents | null;
export declare function pasteCanvasSelection(
  ctx: ClipboardCanvas,
  catalog: ClipboardCatalog,
  contents: ClipboardContents,
  point?: Point
): { kind: string; code?: string; nodes?: string[]; edges?: string[] };

export type PreparedCard =
  | {
      kind: "ready";
      frozen: {
        version: 2;
        manifest: SubmissionManifest;
        assets: readonly { fileIndex: number; ref: GenerationInputRef }[];
      };
      generateSeed: boolean;
    }
  | { kind: "refused"; code: string; message: string };
export declare function prepareSpecializedCard(
  kind: "videoUpscale" | "model3d",
  data: Record<string, unknown>,
  source: GenerationInputRef | null,
  model: RoutingModel,
  mock: boolean
): PreparedCard;

type CanvasBox = { x: number; y: number; width: number; height: number };
export declare function freeSpotBesideBoxes(
  anchor: CanvasBox,
  size: Pick<CanvasBox, "width" | "height">,
  boxes: readonly CanvasBox[]
): { x: number; y: number };
export declare function promptRevisionKey(
  blockId: string,
  messageId: string
): string;
export declare function readChatCard(data: unknown): {
  modelRef: string;
  promptLinks: Readonly<Record<string, string>>;
};
type ChatWireBase = {
  source: { nodeId: string; handle: string };
  sourceLabel: string;
  index: number;
};
export type ChatWire = ChatWireBase &
  (
    | { kind: "text"; text: string }
    | { kind: "image"; media: GenerationInputRef }
    | { kind: "empty" }
  );
export type ChatIO = {
  getMedia(hash: string): Promise<Blob | undefined>;
  scale(
    blob: Blob,
    max: number
  ): Promise<{ blob: Blob; width: number; height: number; scaled: boolean }>;
};
export type ChatPreparation =
  | { ok: false; error: string }
  | {
      ok: true;
      user?: Extract<NewChatMessage, { role: "user" }>;
      facts: ChatRequestFacts;
      body: {
        version: 2;
        manifest: SubmissionManifest;
        files: readonly Blob[];
      };
      copies: ReadonlyMap<string, Blob>;
      cacheWarningTokens: number | null;
      replyTo: string;
    };
export declare function planChatTurn(options: {
  data: Record<string, unknown>;
  model: ModelSummary;
  history: unknown;
  wired: ChatWire[];
  nodeId: string;
  context: string;
  text: string;
  retry?: string;
  userId: string;
  now: number;
  mock: boolean;
  io: ChatIO;
}): Promise<ChatPreparation>;
export declare function storeChatTurn(
  canvasId: string,
  nodeId: string,
  current: unknown,
  message: NewChatMessage,
  now: number
): SyncHistoryRecord | null;
export declare function readChatReply(
  prepared: Extract<ChatPreparation, { ok: true }>,
  signal: AbortSignal,
  dispatch: () => Promise<Response>,
  onText: (text: string) => void
): Promise<
  | { status: "stopped" | "complete"; text: string; usage?: ChatUsage }
  | { status: "failed"; error: string }
>;

type ReferenceMention = {
  edgeId: string;
  kind: "image" | "video";
  name: string;
  sourceId: string;
  sourceHandle: string | null;
};
export declare function encodePromptReferenceToken(
  mention: ReferenceMention
): string;
export declare function collectReferenceInputs(
  inputs: readonly {
    edgeId: string;
    sourceNodeId: string;
    sourceLabel: string;
  }[],
  edges: readonly {
    id: string;
    source: string;
    sourceHandle?: string | null;
  }[],
  inventory: Parameters<typeof pairInventory>[0],
  imagesOnly?: boolean
): ReferenceMention[];
export declare function resolveReferencePrompt(
  markdown: string,
  options: readonly ReferenceMention[],
  assignments: readonly import("@splayflo/models/contracts/types").InputAssignment[],
  missingName?: (mention: ReferenceMention) => string | undefined,
  namedImages?: boolean,
  imageName?: (index: number) => string
): { text: string; missing?: ReferenceMention };
export declare function kieReferenceName(index: number): string;
export declare function readKeyframeTime(
  data: unknown,
  itemId?: string
): number | undefined;
export type VideoSourceValue = {
  edgeId: string;
  inputIndex: number;
  sourceNodeId: string;
  sourceLabel: string;
  datatype: string;
  payload: unknown;
  orderedItemId?: string;
  shape?: "collection" | "scalar";
};
export declare function buildInputInventory(
  inputs: readonly VideoSourceValue[],
  edges: readonly { id: string; data?: unknown }[],
  pending?: boolean,
  orderedKeyframes?: boolean
): Parameters<typeof pairInventory>[0];
export declare function projectSelectSource(
  data: Record<string, unknown>,
  sourceNodeId: string,
  sourceHandle: string | null
): Record<string, unknown>;
export declare function readSelectedItems(
  data: unknown
): readonly { versionId: string; datatype: string; payload: unknown }[];
export declare function getSourceLabel(
  node: { id: string; type?: string; data: unknown },
  handle: string | null,
  labels: {
    kindTitleFor(kind: string | undefined): string;
    outputLabelFor(kind: string | undefined, handle: string): string;
  }
): string;
