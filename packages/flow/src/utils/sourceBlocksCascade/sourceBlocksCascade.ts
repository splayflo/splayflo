import type { NodeState } from "@splayflo/uikit";

/**
 * Whether a source wired to a required socket stops a cascade: a runner that
 * reads `idle` has nothing to run, and any other node short of `complete` has
 * nothing to send. The planner blocks on it; the blocked notice keeps it
 * until this turns false. One rule, so the two cannot drift.
 */
export function sourceBlocksCascade(
  state: NodeState | undefined,
  isRunner: boolean
): boolean {
  const current = state ?? "idle";
  return isRunner ? current === "idle" : current !== "complete";
}
