import { useStore as useNanoStore } from "@nanostores/react";
import {
  type ConnectionLineComponentProps,
  getBezierPath,
  useStore,
} from "@xyflow/react";
import type { ReactNode } from "react";
import {
  type NodeSocketModality,
  wireColorClass,
} from "@/components/NodeUI/NodeSocket/NodeSocket.tokens";
import { $socketZoneActive } from "@/components/NodeUI/SocketGravity/SocketZones/state";
import { $gravitySnap } from "@/stores/gravitySnap";
import type { Point } from "@/utils/bezier";
import { cn } from "@/utils/cn";
import { previewSocket } from "./previewSocket";
import { WIRE_HALO_CLASS, WIRE_STROKE_CLASS } from "./wire.constants";

export type CurvedConnectionPreviewLineProps = ConnectionLineComponentProps & {
  /** The socket the drag started from; its hue tints the wire, unset is neutral. */
  socket?: NodeSocketModality;
};

/**
 * The wire being dragged in curved style: the same bezier, paint and ends as
 * the curved edge it becomes. React Flow already starts it at the socket's
 * centre (`fromX`/`fromY`); it ends at the pointer, or at the centre of the
 * socket a release would join (`previewSocket`), exactly as the orthogonal
 * preview does.
 */
export function CurvedConnectionPreviewLine({
  fromX,
  fromY,
  fromPosition,
  fromHandle,
  toX,
  toY,
  toPosition,
  toHandle,
  connectionStatus,
  socket,
}: CurvedConnectionPreviewLineProps): ReactNode {
  const caught = useNanoStore($gravitySnap);
  const zones = useNanoStore($socketZoneActive);
  const pointer = useStore(
    (state) => {
      if (!(zones && state.connection.inProgress)) {
        return null;
      }
      const [x, y, zoom] = state.transform;
      return {
        x: (state.connection.pointer.x - x) / zoom,
        y: (state.connection.pointer.y - y) / zoom,
      };
    },
    (a: Point | null, b: Point | null) => a?.x === b?.x && a?.y === b?.y
  );
  // A caught node springs toward the cursor between pointer moves, so the
  // socket is read from the store; the point equality keeps a node that did
  // not move from re-rendering the wire.
  const settled = useStore(
    (state) =>
      previewSocket({
        isValid: connectionStatus === "valid",
        toHandle,
        caught,
        joinSide: fromHandle.type === "source" ? "target" : "source",
        nodeOf: (nodeId) => state.nodeLookup.get(nodeId),
      })?.point ?? null,
    (a: Point | null, b: Point | null) => a?.x === b?.x && a?.y === b?.y
  );
  const to = pointer ?? settled ?? { x: toX, y: toY };
  const [d] = getBezierPath({
    sourceX: fromX,
    sourceY: fromY,
    sourcePosition: fromPosition,
    targetX: to.x,
    targetY: to.y,
    targetPosition: toPosition,
  });

  return (
    <g
      className={cn(
        "opacity-[var(--wire-opacity,0.6)]",
        socket && wireColorClass(socket)
      )}
    >
      <path className={WIRE_HALO_CLASS} d={d} data-slot="connection-halo" />
      <path
        className={WIRE_STROKE_CLASS}
        d={d}
        data-slot="connection-preview"
      />
    </g>
  );
}
