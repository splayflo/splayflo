import type { Node } from "@xyflow/react";
import type { PasteRegistry } from "@/clipboard/types";
import { nodeSizeFields } from "@/utils/nodeSizeFields/nodeSizeFields";

/**
 * Brings stored node sizes back in line with their definition.
 *
 * Two rules, both keyed on the definition:
 * - a node with no size of its own gets the definition's initial size, so it
 *   can be framed and laid out before React Flow measures the DOM;
 * - a node whose definition asks for `sizing: "hint"` loses any pinned
 *   `width`/`height` an earlier version of that definition wrote. React Flow
 *   turns those into inline styles for life, which leaves the node element
 *   taller than the card drawn inside it — dead click and selection area
 *   below the card.
 *
 * A hint-sized card the user resized by hand is the exception to the second
 * rule. `data.cardFit === "manual"` is the only record that a size came from
 * the user, and it is set at the end of the resize gesture. Strip the size
 * with the rest and the card snaps back to hugging its content on the next
 * load, which throws the resize away.
 */
export function reconcileNodeSizes(
  nodes: readonly Node[],
  registry: Pick<PasteRegistry, "definitions">
): Node[] {
  return nodes.map((node) => {
    const definition = node.type
      ? registry.definitions.get(node.type)
      : undefined;
    if (definition === undefined) {
      return node;
    }
    if (definition.sizing === "hint") {
      if (node.data.cardFit === "manual") {
        return node;
      }
      const { width, height, ...rest } = node;
      return { ...rest, ...nodeSizeFields(definition) };
    }
    if (node.width !== undefined || node.height !== undefined) {
      return node;
    }
    if (
      definition.initialWidth === undefined ||
      definition.initialHeight === undefined
    ) {
      return node;
    }
    return { ...node, ...nodeSizeFields(definition) };
  });
}
