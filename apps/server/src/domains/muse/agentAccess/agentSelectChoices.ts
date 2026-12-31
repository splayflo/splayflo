import { planSelectChoices } from "@splayflo/flow/headless";
import { createAgentOutputs } from "./agentOutput";
import { dataOf, nodesOf, readAgentWires } from "./graph/graphState";
import type { AgentCanvasRead } from "./types";
export function agentSelectChoices(
  ctx: AgentCanvasRead,
  id: string,
  port = "select-in"
) {
  const nodes = nodesOf(ctx.graph.doc);
  const findInput = (target: string, handle = "select-in") =>
    readAgentWires(ctx.graph.doc).find(
      (w) => w.target === target && w.targetHandle === handle
    );
  const node = nodes.get(id),
    wire = findInput(id, port),
    local = node && dataOf(node);
  if (!(wire && local)) {
    return [];
  }
  const upstream = nodes.get(wire.source),
    sourceKind = upstream?.get("type");
  if (!upstream || typeof sourceKind !== "string") {
    return [];
  }
  const sourceData = dataOf(upstream)?.toJSON() ?? {};
  const history = ctx.tx.readHistory("llm", wire.source);
  const scalar = createAgentOutputs(ctx)(wire.source, wire.sourceHandle);
  const parent = sourceKind === "select" ? findInput(wire.source) : null;
  return planSelectChoices({
    source: { sourceNodeId: wire.source, sourceHandle: wire.sourceHandle },
    sourceKind,
    sourceData,
    ...(parent
      ? {
          parent: {
            sourceNodeId: parent.source,
            sourceHandle: parent.sourceHandle,
          },
        }
      : {}),
    scalar: scalar?.kind === "image" ? scalar : undefined,
    history: history.kind === "present" ? history.record : null,
    data: local.toJSON(),
  });
}
