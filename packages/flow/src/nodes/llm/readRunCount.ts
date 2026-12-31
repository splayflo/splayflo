import { LLM_RUN_COUNT_MAX } from "./constants";

/**
 * Normalizes a persisted run count. Canvas JSON is untrusted — a legacy
 * snapshot has no `runCount` at all, and a hand-edited one can hold anything.
 */
export function readRunCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 1;
  }
  const floored = Math.floor(value);
  if (floored < 1) {
    return 1;
  }
  return Math.min(floored, LLM_RUN_COUNT_MAX);
}
