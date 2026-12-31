import type { NodeState } from "@splayflo/uikit";

const PICKER_BADGE_LABEL: Record<NodeState, string> = {
  idle: "IDLE",
  ready: "READY",
  running: "RUNNING",
  complete: "COMPLETE",
  error: "ERROR",
  dirty: "STALE",
};

export function getPickerNodeBadge(state: NodeState): string {
  return PICKER_BADGE_LABEL[state];
}
