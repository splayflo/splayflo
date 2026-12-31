import { useStore as useNanoStore } from "@nanostores/react";
import {
  GROUP_SOCKET_OVERHANG_PAD_CLASS,
  GROUP_SOCKET_OVERHANG_PX,
  GroupSocket,
  groupSocketPoint,
  NodeFrame,
} from "@splayflo/uikit";
import {
  EdgeLabelRenderer,
  type ReactFlowState,
  useStore,
} from "@xyflow/react";
import { motion, useMotionValue } from "motion/react";
import * as React from "react";
import type { CanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { $flowMediaImports } from "@/stores/flowMediaImports";
import { cn } from "@/utils/cn";
import { sameSelectionGroup } from "@/utils/sameSelectionGroup/sameSelectionGroup";
import type { SelectionGroup } from "@/utils/selectSelectionGroup/selectSelectionGroup";
import { selectSelectionGroup } from "@/utils/selectSelectionGroup/selectSelectionGroup";
import { useGroupWireDrag } from "@/utils/useGroupWireDrag/useGroupWireDrag";
import { useSelectionDrag } from "@/utils/useSelectionDrag/useSelectionDrag";

export type SelectionGroupOverlayProps = {
  writerStatus: CanvasWriterStatus;
  /** The touch marquee is running; React Flow's store does not know about it. */
  touchMarqueeActive: boolean;
  onGroup?: () => void;
  onDelete: () => void;
};

/**
 * The temporary group: a frame-shaped box around a multi-node selection, in
 * the place and size that Cmd+G would give a frame.
 *
 * Layer: `EdgeLabelRenderer` at `z-[999]`. React Flow gives an unselected node
 * z-index 0 (a frame member its parent's plus 1) and a selected node 1000 or
 * more, and edges stay isolated in their own layer — so the box paints above
 * the edges and unselected cards and below its members, which are all
 * selected. `absolute` is required: z-index does nothing on an unpositioned
 * element.
 *
 * Position through `motion` values (the styling rule's animation channel: the
 * box follows its members while they are dragged), size through SVG
 * attributes. The svg and the `foreignObject` are wider than the box by the
 * socket overhang, because browsers clip a `foreignObject` to its own bounds.
 * The `foreignObject` sits at its svg's origin: Safari places positioned HTML
 * in a `foreignObject` relative to the svg root, and at the origin the two
 * agree.
 *
 * A press anywhere on the box drags the selection (`useSelectionDrag`), as a
 * press on a frame drags the frame; its buttons and socket keep their own.
 */
export function SelectionGroupOverlay({
  writerStatus,
  touchMarqueeActive,
  onGroup,
  onDelete,
}: SelectionGroupOverlayProps) {
  const { definitions } = useFlowRegistry();
  const importing = useNanoStore($flowMediaImports);
  const selector = React.useCallback(
    (state: ReactFlowState) =>
      selectSelectionGroup({
        nodes: state.nodeLookup.values(),
        marqueeActive: state.userSelectionActive || touchMarqueeActive,
        writerStatus,
        definitions,
        importing,
      }),
    [touchMarqueeActive, writerStatus, definitions, importing]
  );
  const group = useStore(selector, sameSelectionGroup);
  const drag = useGroupWireDrag({
    originNodeId: null,
    origin: group ? groupSocketPoint(group) : { x: 0, y: 0 },
  });
  const [box, setBox] = React.useState<HTMLDivElement | null>(null);
  useSelectionDrag(box, writerStatus === "owner");

  // While its own drag runs the box keeps its start bounds: gravity may pull a
  // member that is the target, and the socket the wire starts from must not
  // move under it.
  const frozen = React.useRef<SelectionGroup | null>(null);
  React.useLayoutEffect(() => {
    frozen.current = drag.active ? (frozen.current ?? group) : null;
  }, [drag.active, group]);
  const shown = drag.active && frozen.current !== null ? frozen.current : group;

  const x = useMotionValue(0);
  const y = useMotionValue(0);

  React.useLayoutEffect(() => {
    if (shown !== null) {
      x.set(shown.x);
      y.set(shown.y);
    }
  }, [shown, x, y]);

  if (group === null || shown === null) {
    return null;
  }

  const drawnWidth = shown.width + GROUP_SOCKET_OVERHANG_PX;

  return (
    <EdgeLabelRenderer>
      <motion.div
        className="pointer-events-none absolute top-0 left-0 z-[999]"
        data-flow-height={shown.height}
        data-flow-width={shown.width}
        data-flow-x={shown.x}
        data-flow-y={shown.y}
        data-testid="selection-group"
        ref={setBox}
        style={{ x, y }}
      >
        {/* biome-ignore lint/a11y/noSvgWithoutTitle: a layout box for a foreignObject that holds interactive controls; a title or aria-hidden would hide the Group and Delete buttons from screen readers */}
        <svg className="block" height={shown.height} width={drawnWidth}>
          <foreignObject height={shown.height} width={drawnWidth} x={0} y={0}>
            <div className={cn("h-full", GROUP_SOCKET_OVERHANG_PAD_CLASS)}>
              <NodeFrame
                kind="Selection"
                memberCount={shown.memberIds.length}
                name="Selection"
                onDelete={onDelete}
                onGroup={onGroup}
                socket={
                  shown.hasOutput ? (
                    <GroupSocket
                      interactive={writerStatus === "owner"}
                      // The live member list, not the frozen one: a new list
                      // remounts the socket, React calls socketRef(null), and
                      // the drag planned for the old members cancels.
                      key={group.memberIds.join("|")}
                      onPointerDown={drag.onPointerDown}
                      socketRef={drag.socketRef}
                      state={drag.active ? "active" : "idle"}
                    />
                  ) : null
                }
                tone="selection"
              />
            </div>
          </foreignObject>
        </svg>
      </motion.div>
    </EdgeLabelRenderer>
  );
}
