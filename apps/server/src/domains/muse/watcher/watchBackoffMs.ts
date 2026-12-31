import { WATCH_BASE_MS, WATCH_MAX_MS } from "./constants";

/** 0.7 s, doubling, never more than 15 s: the browser's `nextPollDelayMs`, moved to the server. */
export function watchBackoffMs(attempt: number): number {
  const safe = Math.max(0, attempt);
  return Math.min(WATCH_BASE_MS * 2 ** Math.min(safe, 10), WATCH_MAX_MS);
}
