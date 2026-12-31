import { cn, NodeFlagContext } from "@splayflo/uikit";
import type { NodeTypes } from "@xyflow/react";
import type * as React from "react";
import { useLeaseReadOnly } from "@/storage/useLeaseReadOnly";
import { $flowCascadeBlock } from "@/stores/flowCascadeBlock";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";

type NodeComponent = NodeTypes[string];

/**
 * Wraps a node component so its card wears the error ring while its id is in
 * `$flowCascadeBlock`. Each node selects its own boolean through
 * `useStoreSlice`, so a block coming or going re-renders only the nodes it
 * names, and a re-render keeps the one subscription it has. It also puts the
 * card inside an always-present `display: contents` element that is `inert`
 * while this tab only reads the canvas, unless its kind explicitly supports
 * guarded reader inspection.
 */
export function withNodeFlag(
  Component: NodeComponent,
  options: { allowReaderInspection?: boolean } = {}
): NodeComponent {
  function FlaggedNode(props: React.ComponentProps<NodeComponent>) {
    const flagged = useStoreSlice(
      $flowCascadeBlock,
      (block) => block?.nodeIds.includes(props.id) ?? false
    );
    const readOnly = useLeaseReadOnly();
    return (
      <NodeFlagContext.Provider value={flagged}>
        {/* Always rendered, so a status change never remounts the node, and
            laid out with `display: contents`, so it adds no box. `inert`
            makes every button, field and editor inside the node unreachable
            while this tab only reads the canvas (D3). */}
        <div
          className={cn(
            "contents",
            options.allowReaderInspection && "pointer-events-auto"
          )}
          data-slot="node-read-only-root"
          inert={readOnly && !options.allowReaderInspection}
        >
          <Component {...props} />
        </div>
      </NodeFlagContext.Provider>
    );
  }
  FlaggedNode.displayName = `withNodeFlag(${Component.displayName ?? Component.name})`;
  return FlaggedNode;
}
