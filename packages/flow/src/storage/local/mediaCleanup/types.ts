import type { HistoryKind } from "@/storage/types";

export type StoredHistoryReferences = {
  kind: HistoryKind;
  /** From the record's key; null for a key without the history key's shape. */
  owner: { canvasId: string; nodeId: string } | null;
  references: Set<string>;
};

export type StoredReferences = {
  /** Every stored snapshot, listed or not: canvas id → the asset ids its text names. */
  snapshots: Map<string, Set<string>>;
  /** Canvas ids whose snapshot text did not parse, and was scanned instead. */
  unparseable: string[];
  /** Every stored LLM and text-editor history record. */
  histories: StoredHistoryReferences[];
};

export type CanvasRepairPlan = {
  /** Stored snapshots the list does not hold. */
  recover: string[];
  /** Records whose canvas has neither a list entry nor a snapshot. */
  orphanHistories: StoredHistoryReferences[];
};

export type CanvasRepairResult = {
  recovered: number;
  /** The planned orphans actually deleted; their references no longer count. */
  deletedHistories: StoredHistoryReferences[];
};

export type MediaMarksPlan = {
  /** Unreferenced blobs a pass saw for the first time: marked now. */
  mark: string[];
  /** Blobs referenced again: their mark is cleared. */
  unmark: string[];
  /** Unreferenced blobs whose mark is more than the grace period old. */
  expired: string[];
};
