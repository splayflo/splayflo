import type { GravityDragFrom, GravityTargetHandle } from "@splayflo/uikit";
import type { IsValidFlowConnectionFn } from "../../..";

export type GravityNode = {
  kind: string | undefined;
  data: Record<string, unknown> | undefined;
};

/**
 * Decide whether a gravity drift candidate would form a valid connection,
 * orienting the drag origin and candidate handle onto the isValidConnection
 * function's contract. When the drag started from a source (output), the
 * candidate is the target (input); when it started from a target, the candidate
 * is the source. The source node's data goes along, because an output's
 * datatype may follow it (an image generator's output is an image).
 */
export function isGravityTargetValid(
  from: GravityDragFrom,
  fromNode: GravityNode,
  target: GravityTargetHandle,
  targetNode: GravityNode,
  isValidConnection: IsValidFlowConnectionFn
): boolean {
  return from.isSource
    ? isValidConnection(
        fromNode.kind,
        from.handleId,
        targetNode.kind,
        target.handleId,
        { sourceData: fromNode.data }
      )
    : isValidConnection(
        targetNode.kind,
        target.handleId,
        fromNode.kind,
        from.handleId,
        { sourceData: targetNode.data }
      );
}
