import type { Edge, EdgeProps } from "@xyflow/react";
import type { NodeSocketModality } from "@/components/NodeUI/NodeSocket/NodeSocket.tokens";
import type { WireBand } from "@/utils/wireBands/types";
import type { AnimatedState, AnimationState } from "../animationPacks/types";

export type FlowEdgeState = AnimationState;
export type FlowEdgeAnimatedState = AnimatedState;

export type FlowEdgeData = {
  wireBands?: WireBand[];
  state?: FlowEdgeState;
  /** Set by the editor's slice gesture while the cut line crosses this edge. */
  sliceMarked?: boolean;
};

export type FlowEdgeType = Edge<FlowEdgeData, "flow">;

export type FlowEdgeProps = EdgeProps<FlowEdgeType> & {
  /**
   * The socket the wire leaves, whose hue it takes, muted. The editor resolves
   * it from the source's datatype; left unset, the wire stays neutral.
   */
  socket?: NodeSocketModality;
};
