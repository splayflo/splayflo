import type { NodeState } from "@splayflo/uikit";
import type { CoalesceStateInput } from "./types";

/**
 * A wired but uncommitted coalesce is ready so required downstream inputs can
 * traverse it. The node publishes from an effect as soon as an input resolves;
 * the runner remains for cascades that execute before React re-renders.
 */
export function getCoalesceNodeState({
  wiredCount,
  hasValue,
}: CoalesceStateInput): NodeState {
  if (hasValue) {
    return "complete";
  }
  return wiredCount > 0 ? "ready" : "idle";
}
