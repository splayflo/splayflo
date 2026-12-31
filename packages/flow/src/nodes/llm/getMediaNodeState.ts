import type { NodeState } from "@splayflo/uikit";
import type { VideoJobPhase } from "./types";

/**
 * The state an image or video node publishes, by the rule a text node follows
 * (`getLlmNodeState`): a cascade runs a `ready` parent and skips an `idle`
 * one, so a node with no output that has something to run must be `ready`,
 * or Run downstream goes ahead without its picture. `runnable` means it has
 * something to run: a prompt or a wired input, the text node's test. A node
 * that would still refuse the run, say for a model mismatch, reads `ready`
 * too, so a cascade stops on that error instead of skipping the node.
 *
 * Output decides at rest, whatever the last job did: `succeeded` outlives the
 * picture it produced once that version is deleted. `running` is the node's
 * own batch in flight, which covers the moment a finished job's picture has
 * not landed yet, and the runs of a batch still going after one settles.
 */
export function getMediaNodeState(
  phase: VideoJobPhase,
  node: { hasOutput: boolean; runnable: boolean; running: boolean }
): {
  state: NodeState;
  label: string;
} {
  if (node.running) {
    return { state: "running", label: "RUNNING" };
  }
  switch (phase) {
    case "failed":
    case "missing":
      return { state: "error", label: "ERROR" };
    case "blocked":
      return { state: "error", label: "BLOCKED" };
    case "queued":
    case "running":
    case "downloading":
    case "validating":
    case "storing":
      return { state: "running", label: "RUNNING" };
    default:
      break;
  }
  if (node.hasOutput) {
    return { state: "complete", label: "COMPLETE" };
  }
  if (phase === "cancelled") {
    return { state: node.runnable ? "ready" : "idle", label: "CANCELLED" };
  }
  return node.runnable
    ? { state: "ready", label: "READY" }
    : { state: "idle", label: "IDLE" };
}
