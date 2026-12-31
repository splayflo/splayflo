import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";

export type NameSourceResult =
  | { text: string }
  | { imageAssetId: string }
  | { fileName: string };

export type NameSourceContext = {
  nodes: readonly {
    id: string;
    type?: string;
    data: Record<string, unknown>;
  }[];
  edges: readonly {
    id: string;
    source: string;
    sourceHandle?: string | null;
    target: string;
    targetHandle?: string | null;
  }[];
  runs: Record<string, FlowRunResult>;
  completions: Record<string, FlowLlmCompletion>;
};

export type NameSourceFn = (
  node: { id: string; data: Record<string, unknown> },
  ctx: NameSourceContext
) => NameSourceResult | null;
