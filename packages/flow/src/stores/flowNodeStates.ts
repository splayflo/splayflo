import type { NodeState } from "@splayflo/uikit";
import { atom } from "nanostores";

export const $flowNodeStates = atom<Record<string, NodeState>>({});

export function publishNodeState(nodeId: string, state: NodeState): void {
  $flowNodeStates.set({ ...$flowNodeStates.get(), [nodeId]: state });
}

export function clearNodeState(nodeId: string): void {
  const current = $flowNodeStates.get();
  if (!(nodeId in current)) {
    return;
  }
  const next = { ...current };
  delete next[nodeId];
  $flowNodeStates.set(next);
}

export function resetFlowNodeStates(): void {
  $flowNodeStates.set({});
}
