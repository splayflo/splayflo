import type { NodeState } from "@splayflo/uikit";

/**
 * The state a canvas and a cascade read (spec, "State and the cascade").
 * Never `error`: one rule for both halves of the old 3D Model node.
 */
export function getModelViewNodeState({
  wired,
  model,
  viewCurrent,
}: {
  wired: boolean;
  model: object | null;
  viewCurrent: boolean;
}): NodeState {
  if (!wired) {
    return "idle";
  }
  // No model yet reads ready, so a cascade runs the source first.
  return model !== null && viewCurrent ? "complete" : "ready";
}
