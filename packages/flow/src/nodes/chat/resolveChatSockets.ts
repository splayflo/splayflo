import { isImageMediaRef } from "@/assets/isImageMediaRef";
import { toMediaRef } from "@/assets/toMediaRef";
import {
  type ResolveDatatypeFn,
  type ResolveSourcePayloadFn,
  resolveLlmSocketValue,
} from "@/nodes/llm/resolveLlmSocketValue/resolveLlmSocketValue";
import type { LlmResolvedInput } from "@/nodes/llm/types";
import { wiredText } from "@/nodes/llm/wiredText/wiredText";
import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";
import type { ChatWiredInput } from "./types";

type SocketEdge = {
  id: string;
  source: string;
  sourceHandle?: string | null;
  target: string;
  targetHandle?: string | null;
};

function toWiredInput(
  input: LlmResolvedInput,
  edges: readonly SocketEdge[]
): ChatWiredInput {
  const base = {
    source: {
      nodeId: input.sourceNodeId,
      handle:
        edges.find((edge) => edge.id === input.edgeId)?.sourceHandle ?? "",
    },
    index: input.inputIndex,
    sourceLabel: input.sourceLabel,
  };
  const media = toMediaRef(input.payload);
  if (media !== undefined) {
    // A video or a sound is not sent: the chat reads text and images only.
    return isImageMediaRef(media)
      ? { ...base, kind: "image", media }
      : { ...base, kind: "empty" };
  }
  const text = wiredText(input);
  return text === null
    ? { ...base, kind: "empty" }
    : { ...base, kind: "text", text };
}

/**
 * What the chat's two sockets hold now: each wire into Inputs, in fan-in
 * order, as `ChatWiredInput`; and the Context socket's text, or null while
 * no wire lands on it (a wire that carries nothing reads as "").
 */
export function resolveChatSockets(args: {
  nodeId: string;
  handles: { input: string; context: string };
  nodes: readonly {
    id: string;
    type?: string;
    data: Record<string, unknown>;
  }[];
  edges: readonly SocketEdge[];
  runs: Record<string, FlowRunResult>;
  completions: Record<string, FlowLlmCompletion>;
  handleDatatypes: Readonly<Record<string, string>>;
  resolveSourcePayload: ResolveSourcePayloadFn;
  resolveDatatype?: ResolveDatatypeFn;
}): {
  fanin: readonly LlmResolvedInput[];
  wired: readonly ChatWiredInput[];
  context: string | null;
} {
  const resolve = (socketId: string) =>
    resolveLlmSocketValue({
      socketId,
      inputHandleId: args.handles.input,
      llmNodeId: args.nodeId,
      nodes: args.nodes,
      edges: args.edges,
      runs: args.runs,
      completions: args.completions,
      handleDatatypes: args.handleDatatypes,
      resolveSourcePayload: args.resolveSourcePayload,
      ...(args.resolveDatatype === undefined
        ? {}
        : { resolveDatatype: args.resolveDatatype }),
    });
  const inputs = resolve(args.handles.input);
  const fanin = Array.isArray(inputs) ? inputs : [];
  const contextWired = args.edges.some(
    (edge) =>
      edge.target === args.nodeId && edge.targetHandle === args.handles.context
  );
  return {
    fanin,
    wired: fanin.map((input) => toWiredInput(input, args.edges)),
    context: contextWired
      ? (wiredText(resolve(args.handles.context)) ?? "")
      : null,
  };
}
