import type { Node } from "@xyflow/react";
import { fitFrameToMembers } from "@/utils/fitFrameToMembers/fitFrameToMembers";

/**
 * Applies `fitFrameToMembers` to one frame inside a nodes array.
 *
 * Returns the same array instance when nothing moved, so a caller can hand it
 * straight to `setNodes` without forcing a render.
 */
export function refitFrame(nodes: Node[], frameId: string): Node[] {
  const frame = nodes.find((node) => node.id === frameId);
  if (frame === undefined) {
    return nodes;
  }

  const fit = fitFrameToMembers(
    frame,
    nodes.filter((node) => node.parentId === frameId)
  );
  if (fit.frame === frame) {
    return nodes;
  }

  const patched = new Map<string, Node>([[frame.id, fit.frame]]);
  for (const member of fit.members) {
    patched.set(member.id, member);
  }
  return nodes.map((node) => patched.get(node.id) ?? node);
}
