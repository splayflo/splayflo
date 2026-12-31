import { atom } from "nanostores";

const flowMediaImports = atom<ReadonlySet<string>>(new Set<string>());
const controllers = new Map<string, AbortController>();

export const $flowMediaImports = flowMediaImports;

/** Marks every node in a batch as storing, under one shared abort scope. */
export function beginMediaImport(
  nodeIds: readonly string[],
  controller: AbortController
): void {
  const next = new Set(flowMediaImports.get());
  for (const nodeId of nodeIds) {
    next.add(nodeId);
    controllers.set(nodeId, controller);
  }
  flowMediaImports.set(next);
}

export function endMediaImport(nodeId: string): void {
  const next = new Set(flowMediaImports.get());
  next.delete(nodeId);
  controllers.delete(nodeId);
  flowMediaImports.set(next);
}

export function isMediaImporting(nodeId: string): boolean {
  return flowMediaImports.get().has(nodeId);
}

/**
 * Wipes import state on canvas switch, aborting first.
 *
 * Clearing without aborting would leave the store queue decoding files for a
 * canvas nobody is looking at, and its awaits would resolve into patches for
 * ids that are no longer on screen.
 */
export function resetFlowMediaImports(): void {
  for (const controller of new Set(controllers.values())) {
    controller.abort();
  }
  controllers.clear();
  flowMediaImports.set(new Set<string>());
}
