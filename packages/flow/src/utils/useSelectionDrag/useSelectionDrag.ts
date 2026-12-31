import { useStoreApi } from "@xyflow/react";
import { XYDrag } from "@xyflow/system";
import * as React from "react";

/**
 * Makes `element` a handle that drags the whole selection, the way a press on
 * a frame drags the frame and its members.
 *
 * This is React Flow's own selection drag: `XYDrag` with no node id moves
 * every selected, draggable node, which is what its `NodesSelection` box does.
 * That box is hidden (see `react-flow.css`), so the temporary group borrows
 * its drag. The store's `onNodeDrag` and `onNodeDragStop` still fire, so a
 * selection dropped on a frame joins it exactly as when one member is dragged.
 * A press inside a `nodrag` element — the band's actions, the group socket —
 * keeps its own gesture.
 *
 * Takes the element rather than a ref so the drag binds when the element
 * mounts and unbinds when it leaves.
 */
export function useSelectionDrag(
  element: HTMLElement | null,
  enabled: boolean
): void {
  const store = useStoreApi();
  React.useEffect(() => {
    if (!enabled || element === null) {
      return;
    }
    const drag = XYDrag({ getStoreItems: () => store.getState() });
    drag.update({ domNode: element, noDragClassName: "nodrag" });
    return () => {
      drag.destroy();
    };
  }, [element, enabled, store]);
}
