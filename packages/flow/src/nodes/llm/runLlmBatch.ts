export type RunLlmBatchOutcome = "ok" | "failed" | "aborted" | "unresolved";

export type RunLlmBatchResult = {
  completed: number;
  failed: number;
  aborted: number;
  unresolved: number;
};

export type RunLlmBatchArgs = {
  count: number;
  runOnce: (iteration: number) => Promise<RunLlmBatchOutcome>;
  onSettled: (iteration: number, outcome: RunLlmBatchOutcome) => void;
  /**
   * Maximum iterations in flight at once. Defaults to `count` (all at once).
   * Media runs oversubscribe the provider at full width — `runMediaJobIteration`
   * already has to back off on capacity rejections, which is the provider
   * saying the fan-out is too wide.
   */
  limit?: number;
  /** When this returns true, no new workers are launched. */
  shouldStop?: () => boolean;
};

/**
 * Dispatches iterations 1..count, at most `limit` at a time, and resolves when
 * all have settled. Pure orchestration: it owns no state, writes no store, and
 * cancels nothing — cancellation belongs to the signal each iteration closes
 * over, and the caller clears progress in its own `finally`.
 */
export async function runLlmBatch({
  count,
  runOnce,
  onSettled,
  limit,
  shouldStop,
}: RunLlmBatchArgs): Promise<RunLlmBatchResult> {
  const result: RunLlmBatchResult = {
    completed: 0,
    failed: 0,
    aborted: 0,
    unresolved: 0,
  };
  const width = Math.max(1, Math.min(limit ?? count, count));
  let next = 0;

  const worker = async () => {
    while (true) {
      if (shouldStop?.()) {
        return;
      }
      next += 1;
      const iteration = next;
      if (iteration > count) {
        return;
      }
      let outcome: RunLlmBatchOutcome;
      try {
        outcome = await runOnce(iteration);
      } catch {
        outcome = "failed";
      }
      if (outcome === "ok") {
        result.completed += 1;
      } else if (outcome === "failed") {
        result.failed += 1;
      } else if (outcome === "unresolved") {
        result.unresolved += 1;
      } else {
        result.aborted += 1;
      }
      onSettled(iteration, outcome);
    }
  };

  await Promise.all(Array.from({ length: width }, worker));

  return result;
}
