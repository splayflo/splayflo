import { atom } from "nanostores";

export type FlowRunKind = string;

export type FlowRunResult = {
  nodeId: string;
  kind: FlowRunKind;
  ranAt: number;
  payload: unknown;
};

export const $flowRuns = atom<Record<string, FlowRunResult>>({});

export function recordFlowRun(result: FlowRunResult): void {
  $flowRuns.set({ ...$flowRuns.get(), [result.nodeId]: result });
}

/** Drops a node's run stamp; a no-op when it has none, so nothing re-renders. */
export function clearFlowRun(nodeId: string): void {
  const runs = $flowRuns.get();
  if (!(nodeId in runs)) {
    return;
  }
  const { [nodeId]: _dropped, ...rest } = runs;
  $flowRuns.set(rest);
}

export function resetFlowRuns(): void {
  $flowRuns.set({});
}
