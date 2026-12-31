import { composeMediaPrompt, payloadToString } from "@/nodes/llm";
import {
  type ResolveDatatypeFn,
  type ResolveSourcePayloadFn,
  resolveLlmSocketValue,
} from "@/nodes/llm/resolveLlmSocketValue/resolveLlmSocketValue";
import type {
  NameSourceContext,
  NameSourceFn,
  NameSourceResult,
} from "./types";

export type LlmNameSourceConfig = {
  inputHandle: string;
  systemHandle: string;
  userHandle: string;
  handleDatatypes?: Readonly<Record<string, string>>;
  resolveSourcePayload: ResolveSourcePayloadFn;
  resolveDatatype?: ResolveDatatypeFn;
};

const DEFAULT_CONFIG: LlmNameSourceConfig = {
  inputHandle: "llm-data",
  systemHandle: "llm-system",
  userHandle: "llm-user",
  handleDatatypes: {},
  resolveSourcePayload: (source) => source.data.value,
};

function promptFromSocket(
  socketId: string,
  node: { id: string; data: Record<string, unknown> },
  ctx: NameSourceContext,
  config: LlmNameSourceConfig
): string {
  const resolved = resolveLlmSocketValue({
    socketId,
    inputHandleId: config.inputHandle,
    llmNodeId: node.id,
    nodes: ctx.nodes,
    edges: ctx.edges,
    runs: ctx.runs,
    completions: ctx.completions,
    handleDatatypes: config.handleDatatypes ?? {},
    resolveSourcePayload: config.resolveSourcePayload,
    ...(config.resolveDatatype === undefined
      ? {}
      : { resolveDatatype: config.resolveDatatype }),
  });
  if (Array.isArray(resolved)) {
    return composeMediaPrompt(
      resolved.map((item) => payloadToString(item.payload))
    );
  }
  return resolved ? payloadToString(resolved.payload) : "";
}

function mediaSeed(
  node: { id: string; data: Record<string, unknown> },
  ctx: NameSourceContext,
  config: LlmNameSourceConfig
): string {
  const system =
    promptFromSocket(config.systemHandle, node, ctx, config) ||
    (typeof node.data.systemPrompt === "string" ? node.data.systemPrompt : "");
  const user =
    promptFromSocket(config.userHandle, node, ctx, config) ||
    (typeof node.data.userPrompt === "string" ? node.data.userPrompt : "");
  const inputs = promptFromSocket(config.inputHandle, node, ctx, config);
  return composeMediaPrompt([system, user, inputs]);
}

export function llmNameSource(
  node: { id: string; data: Record<string, unknown> },
  ctx: NameSourceContext,
  config: LlmNameSourceConfig = DEFAULT_CONFIG
): NameSourceResult | null {
  const kind = typeof node.data.kind === "string" ? node.data.kind : "";
  if (kind === "llmVideo") {
    return null;
  }
  if (kind === "llmText") {
    const completion = ctx.completions[node.id];
    return completion && completion.text.trim() !== ""
      ? { text: completion.text }
      : null;
  }
  if (kind !== "llmImage") {
    return null;
  }
  const text = mediaSeed(node, ctx, config);
  return text.trim() === "" ? null : { text };
}

export function createLlmNameSource(config: LlmNameSourceConfig): NameSourceFn {
  return (node, ctx) => llmNameSource(node, ctx, config);
}
