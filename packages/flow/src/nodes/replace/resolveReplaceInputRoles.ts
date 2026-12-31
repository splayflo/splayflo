import type { Edge, Node } from "@xyflow/react";
import { readInputIntent } from "@/nodes/llm/inputRouting/readInputIntent";
import { rankFaninEdges } from "@/utils/rankFaninEdges/rankFaninEdges";
import { REPLACE_INTENTS, REPLACE_ROLES } from "./constants";
import type { ReplaceInput } from "./types";

export function resolveReplaceInputRoles(args: {
  nodeId: string;
  inHandle: string;
  edges: readonly Edge[];
  nodes: readonly Node[];
}) {
  const nodes = new Map(args.nodes.map((node) => [node.id, node]));
  const wires = rankFaninEdges(args.edges, args.nodeId, args.inHandle, (id) =>
    nodes.has(id)
  );
  const explicitSources = wires.filter(({ edge }) => {
    const intent = readInputIntent(edge.data);
    return (
      intent.kind === REPLACE_INTENTS.explicit &&
      intent.role === REPLACE_ROLES.source
    );
  });
  let sourceChosen = explicitSources.length > 0;
  return wires.flatMap(({ edge, index }) => {
    const node = nodes.get(edge.source);
    if (!node) {
      return [];
    }
    const intent = readInputIntent(edge.data);
    let role: ReplaceInput["role"] = REPLACE_ROLES.reference;
    let issue: string | undefined;
    if (intent.kind === REPLACE_INTENTS.excluded) {
      role = REPLACE_ROLES.exclude;
    } else if (intent.kind === REPLACE_INTENTS.explicit) {
      if (intent.role === REPLACE_ROLES.source) {
        role = REPLACE_ROLES.source;
        if (explicitSources.length > 1) {
          issue = "Choose one Source image.";
        }
      } else if (intent.role !== REPLACE_ROLES.reference) {
        issue = "Choose Source, Reference, or Exclude for this input.";
      }
    } else if (!sourceChosen) {
      role = REPLACE_ROLES.source;
      sourceChosen = true;
    }
    return [
      {
        edge,
        index,
        intent,
        role,
        ...(issue ? { issue } : {}),
      },
    ];
  });
}
