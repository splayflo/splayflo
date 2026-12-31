import { readInputIntent } from "@/nodes/llm/inputRouting/readInputIntent";
import { readKeyframeTime } from "@/nodes/llm/inputRouting/readKeyframeTime";
/** The edge fields socket resolution and ranking need. */
export type ResolverEdgeView = {
  data?: unknown;
  id: string;
  source: string;
  sourceHandle: string | null;
  target: string;
  targetHandle: string | null;
};

/**
 * Element-wise equality for a node's edge view. The LLM node selects its
 * incoming edges out of the React Flow store on every store change; without
 * this the fresh array would re-render the node (and re-resolve every socket)
 * whenever any node on the canvas moved.
 */
export function sameResolverEdges(
  a: readonly ResolverEdgeView[],
  b: readonly ResolverEdgeView[]
): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (const [index, left] of a.entries()) {
    const right = b[index];
    const leftIntent = readInputIntent(left.data);
    const rightIntent = readInputIntent(right.data);
    if (
      leftIntent.kind !== rightIntent.kind ||
      (leftIntent.kind === "explicit" &&
        rightIntent.kind === "explicit" &&
        leftIntent.role !== rightIntent.role) ||
      readKeyframeTime(left.data) !== readKeyframeTime(right.data) ||
      left.id !== right.id ||
      left.source !== right.source ||
      left.sourceHandle !== right.sourceHandle ||
      left.target !== right.target ||
      left.targetHandle !== right.targetHandle
    ) {
      return false;
    }
  }
  return true;
}
