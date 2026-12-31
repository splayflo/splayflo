import { atom } from "nanostores";

export type NodeRunOutcome = { ok: true } | { ok: false; error?: string };

/**
 * Reserved `NodeRunOutcome.error` for a run the user cancelled, a run
 * superseded by a newer one, and a run abandoned at unmount. There is no
 * abort variant, so those arrive as failures; `useCascadeRun` keys on this
 * value to stay silent instead of toasting every cancel.
 */
export const ABORTED_ERROR = "Aborted";

/** Executes a node's request. Resolves { ok: false } on failure — never rejects. */
export type NodeRunner = () => Promise<NodeRunOutcome>;

export const $flowNodeRunners = atom<ReadonlyMap<string, NodeRunner>>(
  new Map()
);

export function registerNodeRunner(nodeId: string, runner: NodeRunner): void {
  const next = new Map($flowNodeRunners.get());
  next.set(nodeId, runner);
  $flowNodeRunners.set(next);
}

export function unregisterNodeRunner(nodeId: string): void {
  const current = $flowNodeRunners.get();
  if (!current.has(nodeId)) {
    return;
  }

  const next = new Map(current);
  next.delete(nodeId);
  $flowNodeRunners.set(next);
}

export function resetFlowNodeRunners(): void {
  $flowNodeRunners.set(new Map());
}
