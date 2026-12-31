import type { SnapCandidate } from "@splayflo/uikit";

/**
 * Whether a connection React Flow proposes mid-drag ends on the socket gravity
 * has caught. The drag's own socket is one end; the caught socket must be the
 * other, whichever direction the drag runs.
 */
export function joinsCaughtSocket(
  connection: {
    source: string;
    sourceHandle?: string | null;
    target: string;
    targetHandle?: string | null;
  },
  caught: SnapCandidate
): boolean {
  if (!caught) {
    return false;
  }
  return (
    (connection.target === caught.nodeId &&
      connection.targetHandle === caught.handleId) ||
    (connection.source === caught.nodeId &&
      connection.sourceHandle === caught.handleId)
  );
}
