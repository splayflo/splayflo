import type { Node } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";

/**
 * The size fields a definition contributes to a node, in the shape its
 * `sizing` asks for: pinned dimensions React Flow keeps as inline styles, or
 * hints it drops once the node is measured.
 */
export function nodeSizeFields(
  definition: Pick<
    FlowNodeSpec<Record<string, unknown>>,
    "initialWidth" | "initialHeight" | "sizing"
  >
): Pick<Node, "width" | "height" | "initialWidth" | "initialHeight"> {
  const { initialWidth, initialHeight } = definition;
  if (definition.sizing === "hint") {
    return {
      ...(initialWidth === undefined ? {} : { initialWidth }),
      ...(initialHeight === undefined ? {} : { initialHeight }),
    };
  }
  return {
    ...(initialWidth === undefined ? {} : { width: initialWidth }),
    ...(initialHeight === undefined ? {} : { height: initialHeight }),
  };
}
