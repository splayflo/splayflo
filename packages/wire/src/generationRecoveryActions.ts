/** Both node notices and the attention panel use the persisted outcome. */
export function generationRecoveryActions(run: {
  execution: unknown;
  output: unknown;
  delivery: unknown;
  diagnostic?: unknown;
  canCheckAgain?: unknown;
  canRetryResult?: unknown;
}) {
  const { execution, output, delivery } = run;
  return {
    canCheckAgain:
      typeof run.canCheckAgain === "boolean"
        ? run.canCheckAgain
        : run.diagnostic !== "suno_submission_unknown" &&
          run.diagnostic !== "suno_result_expired" &&
          (execution === "succeeded" ||
            execution === "submission_unknown" ||
            execution === "result_unknown"),
    canRetryResult:
      typeof run.canRetryResult === "boolean"
        ? run.canRetryResult
        : run.diagnostic !== "suno_result_expired" &&
          execution === "succeeded" &&
          ((output === "ready" && delivery === "blocked") ||
            (output === "blocked" && delivery === "pending")),
  };
}
