const BASE_DELAY_MS = 700;
const MAX_DELAY_MS = 15_000;

export function nextPollDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, attempt);
  return Math.min(BASE_DELAY_MS * 2 ** Math.min(safeAttempt, 10), MAX_DELAY_MS);
}
