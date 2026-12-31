import { atom } from "nanostores";

export type LlmBatchProgress = {
  completed: number;
  failed: number;
  unresolved: number;
  total: number;
};

/**
 * Per-node multi-run progress. An entry exists only while a batch is in
 * flight, so its presence is also what keeps the node rendering as running
 * across the gaps between iterations — the run lifecycle returns to `idle`
 * after every single iteration and cannot serve that purpose.
 */
export const $flowLlmBatchProgress = atom<Record<string, LlmBatchProgress>>({});

export function startLlmBatch(nodeId: string, total: number): void {
  publishLlmBatchProgress(nodeId, {
    completed: 0,
    failed: 0,
    unresolved: 0,
    total,
  });
}

export function publishLlmBatchProgress(
  nodeId: string,
  progress: LlmBatchProgress
): void {
  $flowLlmBatchProgress.set({
    ...$flowLlmBatchProgress.get(),
    [nodeId]: progress,
  });
}

export function recordLlmBatchSettle(
  nodeId: string,
  outcome: "ok" | "failed" | "unresolved"
): void {
  const current = $flowLlmBatchProgress.get();
  const entry = current[nodeId];
  if (!entry) {
    return;
  }
  $flowLlmBatchProgress.set({
    ...current,
    [nodeId]: {
      ...entry,
      completed: entry.completed + (outcome === "ok" ? 1 : 0),
      failed: entry.failed + (outcome === "failed" ? 1 : 0),
      unresolved: entry.unresolved + (outcome === "unresolved" ? 1 : 0),
    },
  });
}

export function clearLlmBatchProgress(nodeId: string): void {
  const current = $flowLlmBatchProgress.get();
  if (!(nodeId in current)) {
    return;
  }
  const next = { ...current };
  delete next[nodeId];
  $flowLlmBatchProgress.set(next);
}

export function llmBatchProgressFor(nodeId: string): LlmBatchProgress | null {
  return $flowLlmBatchProgress.get()[nodeId] ?? null;
}

export function resetFlowLlmBatchProgress(): void {
  $flowLlmBatchProgress.set({});
}
