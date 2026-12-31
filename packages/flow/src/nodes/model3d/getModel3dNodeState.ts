import type { NodeState } from "@splayflo/uikit";

/**
 * The state a canvas and a cascade read (spec, "The node's state and the
 * cascade"). Never `error`: the planner runs an `error` parent, and a node
 * holding a model would be billed again.
 */
export function getModel3dNodeState({
  source,
  media,
  running,
}: {
  source: "picture" | "empty" | "collection" | "multiple" | "unwired";
  media: object | null;
  running: boolean;
}): NodeState {
  if (running) {
    return "running";
  }
  if (media !== null) {
    return "complete";
  }
  // A wire that carries nothing yet reads ready: a cascade runs the source first.
  return source === "unwired" ? "idle" : "ready";
}
