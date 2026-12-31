export function isStaleRun(
  startedRunId: number,
  currentRunId: number
): boolean {
  return startedRunId !== currentRunId;
}
