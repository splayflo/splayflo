import { FlowEdge, type FlowEdgeProps } from "@splayflo/uikit";
import { useStore } from "@xyflow/react";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { resolveOutputDatatype } from "@/registry/resolveOutputDatatype";
import { socketForDatatype } from "@/registry/socketForDatatype";
import { useLeaseReadOnly } from "@/storage/useLeaseReadOnly";

/**
 * The canvas edge: UIKit's `FlowEdge`, tinted by the socket it leaves.
 *
 * The datatype is resolved live from the source node, because a generate,
 * reduce or coalesce output only knows what it carries from its own data. The
 * selector returns the datatype string, so an edge re-renders when that
 * changes and not on every edit to its source. A tab that only reads the
 * canvas gets no delete button (D3).
 */
export function DatatypeEdge(props: FlowEdgeProps) {
  const registry = useFlowRegistry();
  const readOnly = useLeaseReadOnly();
  const datatype = useStore((state) =>
    resolveOutputDatatype(
      registry,
      props.sourceHandleId,
      state.nodeLookup.get(props.source)?.data
    )
  );

  return (
    <FlowEdge
      {...props}
      deletable={props.deletable !== false && !readOnly}
      socket={socketForDatatype(datatype)}
    />
  );
}
