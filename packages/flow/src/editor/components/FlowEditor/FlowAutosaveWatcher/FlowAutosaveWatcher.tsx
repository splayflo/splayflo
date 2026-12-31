import { useStore as useReactFlowStore } from "@xyflow/react";
import * as React from "react";

type FlowAutosaveWatcherProps = {
  /** Called whenever the node or edge set changes, except on mount. */
  onChange: () => void;
};

/**
 * Watches React Flow's node/edge arrays and reports changes. It renders
 * nothing, and that is the entire point: subscribing to `state.nodes` re-renders
 * whoever does it, and any writer that replaces the array — a drag, an
 * `updateNodeData` call, a system write — does so on every change. (Streamed
 * LLM text does not: it publishes into `$flowLlmCompletions`, not node data.)
 * Held in the editor body, that subscription re-rendered the canvas controls,
 * star field, and node picker on every such write. Here it re-renders a leaf
 * that returns null.
 *
 * Mount is skipped: React Flow replaces the initial arrays while seeding its
 * store, which would otherwise schedule a save for a canvas nobody touched.
 */
export function FlowAutosaveWatcher({
  onChange,
}: FlowAutosaveWatcherProps): null {
  const nodes = useReactFlowStore((state) => state.nodes);
  const edges = useReactFlowStore((state) => state.edges);
  const isFirstRunRef = React.useRef(true);

  React.useEffect(() => {
    if (isFirstRunRef.current) {
      isFirstRunRef.current = false;

      return;
    }

    onChange();
  }, [nodes, edges, onChange]);

  return null;
}
