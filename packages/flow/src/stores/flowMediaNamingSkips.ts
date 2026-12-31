import { atom } from "nanostores";

const flowMediaNamingSkips = atom<ReadonlySet<string>>(new Set<string>());

export const $flowMediaNamingSkips = flowMediaNamingSkips;

/**
 * Nodes whose auto-naming must not take the vision route.
 *
 * A store rather than a flag on node data: on `data` it would persist to the
 * canvas snapshot, copy with the node, and need stripping in two places.
 */
export function skipVisionNaming(nodeIds: readonly string[]): void {
  const next = new Set(flowMediaNamingSkips.get());
  for (const nodeId of nodeIds) {
    next.add(nodeId);
  }
  flowMediaNamingSkips.set(next);
}

export function clearVisionNamingSkip(nodeId: string): void {
  if (!flowMediaNamingSkips.get().has(nodeId)) {
    return;
  }
  const next = new Set(flowMediaNamingSkips.get());
  next.delete(nodeId);
  flowMediaNamingSkips.set(next);
}

export function isVisionNamingSkipped(nodeId: string): boolean {
  return flowMediaNamingSkips.get().has(nodeId);
}

export function resetFlowMediaNamingSkips(): void {
  flowMediaNamingSkips.set(new Set<string>());
}
