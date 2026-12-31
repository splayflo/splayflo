import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";

export type MergeSeparatorKind =
  | "blank-line"
  | "newline"
  | "space"
  | "comma"
  | "custom";

export type MergeNodeState = {
  kind: "merge";
  name: string;
  nameCleared: boolean;
  separator: MergeSeparatorKind;
  customSeparator: string;
  value: string;
  datatype: string | null;
};

export type MergeWire = {
  edgeId: string;
  source: string;
  sourceHandle: string | null;
  index: number;
  loops: boolean;
};

export type MergePart = {
  edgeId: string;
  index: number;
  label: string;
  datatype: string;
  text: string;
  skipped: "datatype" | "loop" | null;
};

export type MergeStateInput = { wiredCount: number; hasValue: boolean };

export type MergeNodeConfig = {
  inHandle: string;
  outHandle: string;
  resolveSourcePayload: (
    sourceNode: { id: string; data: Record<string, unknown> },
    sourceHandle: string | null | undefined,
    runs: Record<string, FlowRunResult>,
    completions: Record<string, FlowLlmCompletion>
  ) => unknown;
  resolveDatatype?: (
    sourceNode: { id: string; data: Record<string, unknown> },
    sourceHandle: string
  ) => string | undefined;
  handleDatatypes: Readonly<Record<string, string>>;
};
