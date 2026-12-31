import { atom } from "nanostores";

/**
 * The last blocked cascade on this canvas: the node that was run, the nodes
 * whose empty output blocked it and the wires that carry that output.
 * `<CascadeBlockNotice />` turns it into the toast and prunes it; the node and
 * wire rings read it.
 */
export type FlowCascadeBlock = {
  /** Minted per block. Guards a late `onDismiss` from clearing a newer block. */
  token: string;
  /** The node whose Run was blocked; the block lasts while its wires lead here. */
  targetNodeId: string;
  nodeIds: readonly string[];
  edgeIds: readonly string[];
};

export const $flowCascadeBlock = atom<FlowCascadeBlock | null>(null);

let minted = 0;

/** Records a blocked cascade under a fresh token, replacing any earlier one. */
export function setFlowCascadeBlock(ids: {
  targetNodeId: string;
  nodeIds: readonly string[];
  edgeIds: readonly string[];
}): FlowCascadeBlock {
  minted += 1;
  const block: FlowCascadeBlock = {
    token: `cascade-block-${minted}`,
    targetNodeId: ids.targetNodeId,
    nodeIds: [...ids.nodeIds],
    edgeIds: [...ids.edgeIds],
  };
  $flowCascadeBlock.set(block);
  return block;
}

/**
 * Narrows the current block to what still blocks, keeping its token so the
 * open toast updates in place. Nothing left clears it. A stale token is
 * ignored.
 */
export function narrowFlowCascadeBlock(
  token: string,
  ids: { nodeIds: readonly string[]; edgeIds: readonly string[] }
): void {
  const current = $flowCascadeBlock.get();
  if (current === null || current.token !== token) {
    return;
  }
  if (ids.nodeIds.length === 0) {
    $flowCascadeBlock.set(null);
    return;
  }
  $flowCascadeBlock.set({
    token,
    targetNodeId: current.targetNodeId,
    nodeIds: [...ids.nodeIds],
    edgeIds: [...ids.edgeIds],
  });
}

/** Clears the block; with a token, only while that block is still current. */
export function clearFlowCascadeBlock(token?: string): void {
  const current = $flowCascadeBlock.get();
  if (current === null) {
    return;
  }
  if (token !== undefined && current.token !== token) {
    return;
  }
  $flowCascadeBlock.set(null);
}

export function resetFlowCascadeBlock(): void {
  $flowCascadeBlock.set(null);
}
