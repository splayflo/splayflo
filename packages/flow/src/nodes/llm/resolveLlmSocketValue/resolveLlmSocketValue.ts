import type {
  FlowHistorySnapshot,
  ResolveSourceCollectionFn,
} from "@/collections/types";
import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import type { LlmResolvedInput } from "@/nodes/llm/types";
import { SELECT_OUT } from "@/nodes/sequences/constants";
import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import { outputLabelFor } from "@/stores/flowOutputLabels";
import type { FlowRunResult } from "@/stores/flowRuns";
import { rankFaninEdges } from "@/utils/rankFaninEdges/rankFaninEdges";

export type ResolveSourcePayloadFn = (
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string | null | undefined,
  runs: Record<string, FlowRunResult>,
  completions: Record<string, FlowLlmCompletion>
) => unknown;

export type ResolveDatatypeFn = (
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string
) => string | undefined;

/**
 * True when the wired output's value is itself a list of items (a reduce with a
 * "many" selector). Only such a wire fans out into one input per item.
 */
export type FansOutSourceFn = (
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string
) => boolean;

export type ResolveLlmSocketArgs = {
  socketId: string;
  /** The fanin input handle id — when socketId equals it, all wires resolve. */
  inputHandleId: string;
  llmNodeId: string;
  /** `type` lets `getSourceLabel` fall back to the kind title. */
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
  handleDatatypes: Readonly<Record<string, string>>;
  resolveSourcePayload: ResolveSourcePayloadFn;
  resolveDatatype?: ResolveDatatypeFn;
  resolveSourceCollection?: ResolveSourceCollectionFn;
  histories?: FlowHistorySnapshot;
  canvasId?: string;
  /**
   * Every other wire sends the source's cursor value — the version its picker
   * shows — never the source's whole history. Absent, no wire fans out.
   */
  fansOutSource?: FansOutSourceFn;
};

export function resolveLlmSocketValue(
  args: ResolveLlmSocketArgs
): LlmResolvedInput[] | LlmResolvedInput | null {
  const incoming = args.edges.filter(
    (e) => e.target === args.llmNodeId && e.targetHandle === args.socketId
  );

  const toValue = (
    edge: (typeof incoming)[number],
    inputIndex: number
  ): LlmResolvedInput | null => {
    const source = args.nodes.find((n) => n.id === edge.source);
    if (!source) {
      return null;
    }
    const handle = edge.sourceHandle ?? "";
    const output = outputLabelFor(
      source.type ??
        (typeof source.data.kind === "string" ? source.data.kind : undefined),
      handle
    );
    return {
      edgeId: edge.id,
      inputIndex,
      sourceNodeId: source.id,
      sourceLabel: getSourceLabel(source, edge.sourceHandle),
      ...(output === "" ? {} : { sourceOutput: output }),
      datatype:
        args.resolveDatatype?.(source, handle) ??
        args.handleDatatypes[handle] ??
        "text",
      // Undefined means "nothing produced yet". The wire keeps its slot so the
      // number the user sees is the number the model is told.
      payload: args.resolveSourcePayload(
        source,
        edge.sourceHandle,
        args.runs,
        args.completions
      ),
    };
  };

  const toValues = (
    edge: (typeof incoming)[number],
    inputIndex: number
  ): LlmResolvedInput[] => {
    const single = toValue(edge, inputIndex);
    if (!single) {
      return [];
    }
    const source = args.nodes.find((n) => n.id === edge.source);
    if (!source) {
      return [];
    }
    if (
      !(
        args.fansOutSource?.(source, edge.sourceHandle ?? "") &&
        args.resolveSourceCollection &&
        args.histories
      )
    ) {
      return [single];
    }
    const items = args.resolveSourceCollection(
      source,
      edge.sourceHandle,
      args.histories,
      args.canvasId ?? ""
    );
    if (items.length === 0) {
      return [
        {
          ...single,
          datatype:
            single.datatype === "image-collection" ? "image" : single.datatype,
          shape: "collection",
        },
      ];
    }
    return items.map((item) => ({
      edgeId: edge.id,
      ...(edge.sourceHandle === SELECT_OUT ||
      single.datatype === "image-collection"
        ? { orderedItemId: item.versionId }
        : {}),
      shape: "collection",
      inputIndex,
      sourceNodeId: source.id,
      sourceLabel: single.sourceLabel,
      datatype: item.datatype,
      payload: item.payload,
    }));
  };

  if (args.socketId === args.inputHandleId) {
    const values: LlmResolvedInput[] = [];
    const ranked = rankFaninEdges(
      args.edges,
      args.llmNodeId,
      args.inputHandleId,
      (nodeId) => args.nodes.some((node) => node.id === nodeId)
    );
    for (const { edge, index } of ranked) {
      values.push(...toValues(edge, index));
    }
    return values;
  }

  const first = incoming[0];
  if (!first) {
    return null;
  }
  const value = toValue(first, 1);
  if (!value) {
    return null;
  }
  // Single-value sockets kept their "" fallback for an unproduced upstream;
  // only the fan-in path carries `undefined` through.
  return value.payload === undefined ? { ...value, payload: "" } : value;
}
