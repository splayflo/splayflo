import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import type { SequenceRunTag } from "@/nodes/sequences/types";
import type { FlowTextEditorHistoryRecord } from "@/textEditorHistory/types";

/**
 * One entry of a node's history as it travels to a collection consumer.
 * `index` is the position within a version's media (the batch axis, always 0
 * today). Position in the collection is an ordinal, derived at resolve time
 * and never stored.
 *
 * `versionNumber` is the human-readable number the producing history assigned
 * (`v3`), absent for sources that keep no numbered history.
 */
export type CollectionItem = {
  sequence?: SequenceRunTag;
  versionId: string;
  index: number;
  datatype: string;
  payload: unknown;
  createdAt: number;
  versionNumber?: number;
  selected?: boolean;
  /** Position in an audio version. The Viewer can audition this item locally. */
  takePosition?: number;
  /** The generating model's display name; LLM histories only. */
  modelName?: string;
  /** The version came from the mock adapter; LLM histories only. */
  mock?: boolean;
  /** Position in the video sampled by Capture Frame. */
  capturePosition?: number;
};

/** Store snapshots passed to collection resolvers, mirroring how `runs` and
 *  `completions` are passed to `resolveSourcePayload`. */
export type FlowHistorySnapshot = {
  llm: Record<string, FlowLlmHistoryRecord>;
  textEditor: Record<string, FlowTextEditorHistoryRecord>;
};

export type ResolveSourceCollectionFn = (
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string | null | undefined,
  histories: FlowHistorySnapshot,
  canvasId: string
) => readonly CollectionItem[];
