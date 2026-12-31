import { placeMuseFallback } from "@splayflo/wire";
import type * as Y from "yjs";
import { isRecord } from "@/types/typeguards";
import { agentCard } from "./agentCatalog";
import { writeAgentWireFields } from "./agentWireFields";
import { createAgentGraphNode } from "./createAgentGraphNode";
import {
  appendRank,
  identityOf,
  nodesOf,
  readPosition,
  wiresOf,
} from "./graphState";
import type { AgentWire } from "./types";

export function insertReplaceFallback(
  doc: Y.Doc,
  sourceId: string,
  sourceHandle: string,
  targetId: string,
  existing: AgentWire[],
  allocateId: () => string,
  label: string
) {
  const nodes = nodesOf(doc),
    wires = wiresOf(doc);
  // Automatic picks the first source unless an existing input already claims it.
  if (
    existing.some((e) => {
      const d = wires.get(e.id)?.toJSON().data;
      const intent =
        isRecord(d) && isRecord(d.llmInputIntent)
          ? d.llmInputIntent.intent
          : null;
      return (
        !isRecord(intent) ||
        intent.kind === "automatic" ||
        (intent.kind === "explicit" && intent.role === "sourceImage")
      );
    })
  ) {
    return null;
  }
  const card = agentCard("coalesce");
  if (!card) {
    throw new Error("Missing registered Coalesce card");
  }
  const boxes = [...nodes].flatMap(([id, n]) => {
    const pos = readPosition(n.get("position")),
      hint = agentCard(n.get("type"))?.sizeHint;
    const width = n.get("width"),
      height = n.get("height"),
      parentId = n.get("parentId");
    return pos
      ? [
          {
            id,
            ...pos,
            width: typeof width === "number" ? width : (hint?.width ?? 0),
            height: typeof height === "number" ? height : (hint?.height ?? 0),
            parentId: typeof parentId === "string" ? parentId : undefined,
          },
        ]
      : [];
  });
  const id = allocateId();
  if (nodes.has(id)) {
    throw new Error("Duplicate Coalesce ID");
  }
  const map = createAgentGraphNode(doc, id, label, {
    op: "create_node",
    kind: "coalesce",
    name: "fallback",
    position: placeMuseFallback(targetId, card.sizeHint, boxes),
  });
  const identity = identityOf(id, map);
  if (!identity) {
    throw new Error("Missing Coalesce identity");
  }
  const add = (source: string, handle: string, input: string) => {
    const wire = allocateId(),
      rank = appendRank(wires);
    if (wires.has(wire)) {
      throw new Error("Duplicate Coalesce wire ID");
    }
    writeAgentWireFields(doc, wire, {
      source,
      sourceHandle: handle,
      target: id,
      targetHandle: input,
      type: "flow",
      data: { state: "idle" },
      ...(rank ? { rank } : {}),
    });
    return wire;
  };
  return {
    identity,
    wires: [
      add(sourceId, sourceHandle, "coalesce-fallback"),
      add(targetId, "replace-out", "coalesce-primary"),
    ],
  };
}
