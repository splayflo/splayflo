import { useEdgeStyle } from "@/stores/edgeStyle";
import { CurvedFlowEdge } from "./CurvedFlowEdge";
import type { FlowEdgeProps } from "./FlowEdge.types";
import { RoutedFlowEdge } from "./RoutedFlowEdge";

/**
 * One wire, drawn in whichever style the canvas is set to.
 *
 * The split is at the top because the two styles source their geometry from
 * different places — props versus the solved-route store — and a component
 * cannot conditionally call a hook. Both hand off to `FlowEdgeWire`, which owns
 * everything a wire paints.
 */
export function FlowEdge(props: FlowEdgeProps) {
  const style = useEdgeStyle();

  return style === "orthogonal" ? (
    <RoutedFlowEdge {...props} />
  ) : (
    <CurvedFlowEdge {...props} />
  );
}
