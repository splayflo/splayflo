import type { XYPosition } from "@xyflow/react";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import type { FlowRunResult } from "@/stores/flowRuns";
import type { TextImportCandidate } from "@/textEditorHistory/types";

/** Handle IDs for a text editor node. */
export type TextEditorNodeHandles = {
  /** Snapshot-import input — wires upstream text into the version history. */
  input: string;
  /** Committed markdown output. */
  out: string;
};

/** Minimal source-node shape a candidate resolver receives. */
export type TextEditorImportSourceNode = {
  id: string;
  type?: string;
  data: unknown;
};

/**
 * Domain-specific resolver: given the wired source, produce the import
 * candidate (or null when nothing is importable). Use `runs` only for sources that depend on a run.
 */
export type ResolveTextImportCandidateFn = (args: {
  sourceNode: TextEditorImportSourceNode | undefined;
  sourceHandle: string | null;
  runs: Record<string, FlowRunResult>;
  llmHistory: FlowLlmHistoryRecord | null;
}) => TextImportCandidate | null;

/** Runtime slice the bound component needs (no state creator). */
export type TextEditorNodeRuntimeConfig = {
  allowReaderInspection?: boolean;
  handles: TextEditorNodeHandles;
  resolveCandidate: ResolveTextImportCandidateFn;
};

export type TextEditorNodeConfig<TState extends Record<string, unknown>> =
  TextEditorNodeRuntimeConfig & {
    stateCreator: () => TState;
    defaultPosition?: XYPosition;
  };
