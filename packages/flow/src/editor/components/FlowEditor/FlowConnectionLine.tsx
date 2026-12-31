import {
  ConnectionPreviewLine,
  CurvedConnectionPreviewLine,
  useEdgeStyle,
} from "@splayflo/uikit";
import type { ConnectionLineComponentProps } from "@xyflow/react";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { sourceSocket } from "./sourceSocket";

/**
 * The wire being dragged, drawn as the edge it becomes in either style: same
 * path, ends and paint, including the source socket's hue. A drag started from
 * an input has no source yet, so it stays neutral until it is released.
 */
export function FlowConnectionLine(props: ConnectionLineComponentProps) {
  const registry = useFlowRegistry();
  const edgeStyle = useEdgeStyle();
  const socket =
    props.fromHandle.type === "source"
      ? sourceSocket(registry, props.fromHandle.id, props.fromNode.data)
      : undefined;

  return edgeStyle === "orthogonal" ? (
    <ConnectionPreviewLine socket={socket} />
  ) : (
    <CurvedConnectionPreviewLine {...props} socket={socket} />
  );
}
