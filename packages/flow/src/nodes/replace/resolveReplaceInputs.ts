import type { Edge, Node } from "@xyflow/react";
import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import { readImagePayload } from "@/nodes/parallaxScene/readImagePayload";
import { REPLACE_ROLES } from "./constants";
import { resolveReplaceInputRoles } from "./resolveReplaceInputRoles";
import type { ReplaceInput } from "./types";

export function resolveReplaceInputs(args: {
  nodeId: string;
  inHandle: string;
  edges: readonly Edge[];
  nodes: readonly Node[];
  resolve: (node: Node, handle: string | null | undefined) => unknown;
}): ReplaceInput[] {
  const nodes = new Map(args.nodes.map((node) => [node.id, node]));
  return resolveReplaceInputRoles(args).flatMap(
    ({ edge, index, intent, role, issue }) => {
      const node = nodes.get(edge.source);
      if (!node) {
        return [];
      }
      const value = readImagePayload(args.resolve(node, edge.sourceHandle));
      const inputIssue =
        role !== REPLACE_ROLES.exclude && value.several
          ? "Choose one image from this collection."
          : issue;
      return [
        {
          edgeId: edge.id,
          index,
          name: getSourceLabel(node, edge.sourceHandle),
          image: value.image,
          intent,
          role,
          ...(inputIssue ? { issue: inputIssue } : {}),
        },
      ];
    }
  );
}
