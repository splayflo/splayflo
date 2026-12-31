export type CoalesceNodeState = {
  kind: "coalesce";
  name: string;
  nameCleared: boolean;
  value: unknown;
  datatype: string | null;
};

export type CoalesceNodeConfig = {
  primaryHandle: string;
  fallbackHandle: string;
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

export type CoalesceStateInput = { wiredCount: number; hasValue: boolean };

import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";
