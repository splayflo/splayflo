import type { FlowEdgeData, NodeState } from "@splayflo/uikit";

type EdgeState = NonNullable<FlowEdgeData["state"]>;

/**
 * Map a source node's lifecycle state onto its outgoing edge's animation state.
 *
 * `wired` (the seat animation) fires only when the source has produced data
 * (`complete`/`dirty`), never on mere connection. A configured-but-unrun source
 * (`ready`) or an unconfigured one (`idle`) leaves the wire dim (`idle`).
 * Total function: an unknown/missing source state falls to `idle`.
 */
export function edgeStateForSource(source: NodeState | undefined): EdgeState {
  switch (source) {
    case "running":
      return "active";
    case "error":
      return "error";
    case "complete":
    case "dirty":
      return "wired";
    default:
      return "idle";
  }
}
