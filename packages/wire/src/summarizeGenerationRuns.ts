import type {
  GenerationBatchCounts,
  GenerationBatchProgress,
  GenerationKind,
  GenerationRunView,
} from "./generationTypes";

type RunState = Pick<
  GenerationRunView,
  "execution" | "output" | "delivery" | "notice" | "resultHash" | "history"
>;
type Outcome = Extract<
  GenerationBatchProgress,
  { phase: "finalized" }
>["outcome"];

export function generationRunNeedsAttention(
  run: Pick<RunState, "execution" | "output" | "delivery">
): boolean {
  return (
    run.execution === "submission_unknown" ||
    run.execution === "result_unknown" ||
    run.output === "blocked" ||
    run.output === "invalid" ||
    run.output === "missing" ||
    run.delivery === "blocked" ||
    run.delivery === "target_gone"
  );
}

function runDisposition(
  run: RunState,
  finalized: boolean
): keyof GenerationBatchCounts {
  if (run.execution === "waiting" || run.execution === "executing") {
    return "pending";
  }
  if (run.delivery === "delivered" || run.delivery === "empty") {
    return run.delivery;
  }
  if (generationRunNeedsAttention(run)) {
    return "attention";
  }
  if (run.execution === "succeeded" && run.delivery === "pending") {
    // A finalized attention result can be staged or delivered on retry.
    return finalized && run.notice === "open" ? "attention" : "pending";
  }
  return run.execution === "canceled" ? "canceled" : "failed";
}

/** Summarize validated child states. A null summary indicates an invalid batch phase. */
export function summarizeGenerationRuns(
  runs: readonly RunState[],
  phase: GenerationBatchProgress["phase"],
  kind: GenerationKind | null
): { counts: GenerationBatchCounts; outcome: Outcome | undefined } | null {
  if (runs.length === 0) {
    return null;
  }
  const counts: GenerationBatchCounts = {
    pending: 0,
    delivered: 0,
    empty: 0,
    failed: 0,
    canceled: 0,
    attention: 0,
  };
  const finalized = phase === "finalized";
  for (const run of runs) {
    const disposition = runDisposition(run, finalized);
    if (
      (run.delivery === "empty" &&
        (kind !== "text" ||
          run.execution !== "succeeded" ||
          run.output !== "ready" ||
          run.history !== undefined ||
          run.resultHash !== undefined)) ||
      (phase === "queued" && run.execution !== "waiting") ||
      ((run.execution === "waiting" || run.execution === "executing") &&
        (run.output !== "pending" ||
          run.delivery !== "pending" ||
          run.notice !== "none" ||
          run.resultHash !== undefined)) ||
      (finalized &&
        (disposition === "pending" ||
          (run.output === "storing" && disposition !== "attention") ||
          (disposition === "attention" && run.notice === "none")))
    ) {
      return null;
    }
    counts[disposition] += 1;
  }
  if (!finalized) {
    return { counts, outcome: undefined };
  }
  // Late recovery updates the live counts but preserves the settled attention outcome.
  if (counts.attention > 0 || runs.some((run) => run.notice === "resolved")) {
    return { counts, outcome: "attention" };
  }
  // Empty text settles a child without delivering a usable result.
  if (counts.delivered > 0) {
    return {
      counts,
      outcome: counts.delivered === runs.length ? "complete" : "partial",
    };
  }
  return {
    counts,
    outcome: counts.canceled === runs.length ? "canceled" : "failed",
  };
}
