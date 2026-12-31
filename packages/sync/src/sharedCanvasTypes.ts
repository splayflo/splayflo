import type { CanvasMutation, ParsedDocId, SyncEvent } from "./types";

/** Provenance assigned when the native row is made. Missing means legacy or ambiguous. */
export type SharedCanvasWriteOrigin = "native" | "new_canvas" | "new_adoption";

export type SharedCanvasManifest = {
  graph: string;
  listing: string;
  histories: Record<string, string>;
};

export type SharedCanvasNativeUpdate = {
  personId: string;
  storeId: string;
  docId: string;
  parsed: ParsedDocId;
  origin: SharedCanvasWriteOrigin | undefined;
  /** Whether the server already held this document before this exchange. */
  existed: boolean;
  /** A list document update can affect several canvases. */
  canvasIds: readonly string[];
  /** Existing list entries replaced with a different value, as opposed to edited or deleted. */
  replacedListCanvasIds: readonly string[];
  pending: boolean;
  /** Fresh graph plus no previously admitted History or list entry. */
  freshCanvas: boolean;
};

export type SharedCanvasChangeKind = "canvas" | "history" | "title" | "deleted";

export type SharedCanvasCommit = {
  personId: string;
  canvasId: string;
  origin: "native" | "generation" | "restore" | "maintenance";
  changes: ReadonlySet<SharedCanvasChangeKind>;
  mutation: CanvasMutation;
  emit: (event: SyncEvent) => void;
};

/** Optional server policy. All callbacks run inside the sync transaction. */
export type SharedCanvasPolicy = {
  acceptNative: (update: SharedCanvasNativeUpdate) => boolean;
  commit: (change: SharedCanvasCommit) => void;
  purge?: (scope: {
    personId: string;
    storeId: string;
    canvasId: string;
  }) => void;
  verifyRestoreAudience: (request: {
    personId: string;
    storeId: string;
    canvasId: string;
    audienceRevision?: number;
  }) => boolean;
};
