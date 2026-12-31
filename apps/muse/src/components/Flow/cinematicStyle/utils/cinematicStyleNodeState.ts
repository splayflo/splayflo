import type { NodeState } from "@splayflo/uikit";

/** Complete once there is text to send; idle otherwise. */
export function cinematicStyleNodeState(value: string): NodeState {
  return value === "" ? "idle" : "complete";
}
