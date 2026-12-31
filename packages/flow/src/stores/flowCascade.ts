import { atom } from "nanostores";

export type FlowCascadeEntry = {
  targetNodeId: string;
  lockedNodeIds: readonly string[];
};

export type FlowCascadeState = {
  cascades: readonly FlowCascadeEntry[];
};

export const CASCADE_LOCK_TARGET_ERROR =
  "lockedNodeIds must include targetNodeId";

export const $flowCascade = atom<FlowCascadeState>({ cascades: [] });

export function tryStartCascade(entry: FlowCascadeEntry): boolean {
  if (!entry.lockedNodeIds.includes(entry.targetNodeId)) {
    throw new Error(CASCADE_LOCK_TARGET_ERROR);
  }

  const current = $flowCascade.get();
  const held = new Set<string>();
  for (const cascade of current.cascades) {
    for (const nodeId of cascade.lockedNodeIds) {
      held.add(nodeId);
    }
  }
  for (const nodeId of entry.lockedNodeIds) {
    if (held.has(nodeId)) {
      return false;
    }
  }

  $flowCascade.set({ cascades: [...current.cascades, entry] });
  return true;
}

export function endCascade(targetNodeId: string): void {
  const current = $flowCascade.get();
  if (
    !current.cascades.some((cascade) => cascade.targetNodeId === targetNodeId)
  ) {
    return;
  }
  $flowCascade.set({
    cascades: current.cascades.filter(
      (cascade) => cascade.targetNodeId !== targetNodeId
    ),
  });
}

export function resetFlowCascade(): void {
  $flowCascade.set({ cascades: [] });
}
