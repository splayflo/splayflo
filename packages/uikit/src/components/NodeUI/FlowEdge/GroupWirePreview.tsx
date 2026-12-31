import { useStore as useNanoStore } from "@nanostores/react";
import {
  getBezierPath,
  Position,
  useReactFlow,
  useStore as useReactFlowStore,
  useStoreApi,
} from "@xyflow/react";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { GROUP_SOCKET_OVERHANG_PX } from "@/components/NodeUI/NodeFrame/NodeFrame.tokens";
import {
  type NodeSocketModality,
  wireColorClass,
} from "@/components/NodeUI/NodeSocket/NodeSocket.tokens";
import type { GravityParams } from "@/components/NodeUI/SocketGravity/SocketGravity.types";
import { MOTION_EASE, MOTION_MS } from "@/motion";
import { $edgeRoutes } from "@/stores/edgeRoutes";
import { useEdgeStyle } from "@/stores/edgeStyle";
import { $groupWireDrag } from "@/stores/groupWireDrag";
import { $groupWireProximity } from "@/stores/groupWireProximity";
import type { Point } from "@/utils/bezier";
import { cn } from "@/utils/cn";
import { RADIUS, roundedPath } from "@/utils/routing";
import { findSeat } from "./findSeat";
import { futureEdgeId } from "./futureEdgeId";
import { groupPreviewOpacity } from "./groupPreviewOpacity";
import {
  GROUP_PREVIEW_ROUTE_PREFIX,
  GROUP_WIRE_ROUTE_ID,
} from "./groupWire.constants";
import { handleCentre } from "./handleCentre";
import { WIRE_HALO_CLASS, WIRE_STROKE_CLASS } from "./wire.constants";

export type GroupWirePreviewProps = {
  /** The editor's gravity parameters; uikit cannot import flow's GRAVITY_PARAMS. */
  params: Pick<
    GravityParams,
    "activationRadius" | "snapDistance" | "pullCurve"
  >;
  /**
   * The socket a member's wire leaves, so its preview takes the hue the edge
   * will have. The group wire itself stays neutral: it stands for every member.
   */
  socketFor?: (
    nodeId: string,
    handleId: string
  ) => NodeSocketModality | undefined;
};

function curve(from: Point, to: Point): string {
  const [d] = getBezierPath({
    sourceX: from.x,
    sourceY: from.y,
    sourcePosition: Position.Right,
    targetX: to.x,
    targetY: to.y,
    targetPosition: Position.Left,
  });
  return d;
}

function Wire({
  d,
  socket,
}: {
  d: string;
  socket?: NodeSocketModality;
}): ReactNode {
  return (
    <g
      className={cn(
        "opacity-[var(--wire-opacity,0.6)]",
        socket && wireColorClass(socket)
      )}
    >
      <path className={WIRE_HALO_CLASS} d={d} />
      <path className={WIRE_STROKE_CLASS} d={d} />
    </g>
  );
}

/**
 * The group wire and the preview wires of a group drag, drawn under the cards
 * like every other wire. Mount it in `EdgeLabelRenderer`, whose layer sits
 * between the edges and the nodes: from `ViewportPortal`, which comes after
 * the nodes, it would paint over the sockets its wires run into.
 *
 * `ConnectionPreviewLine` cannot do this: it draws one wire, and only while
 * React Flow's own connection drag runs. Three opacities apply, each on its own
 * element, because a CSS opacity class overrides an SVG `opacity` attribute on
 * the same element and `motion` writes an inline one: the pull on the outer
 * `<g>`, the target-change fade on `motion.g`, the wire's own paint inside.
 *
 * When the drag ends the whole tree unmounts, `AnimatePresence` included, so
 * no exit fade paints a preview over the edge it just became.
 */
export function GroupWirePreview({
  params,
  socketFor,
}: GroupWirePreviewProps): ReactNode {
  const drag = useNanoStore($groupWireDrag);
  const proximity = useNanoStore($groupWireProximity);
  const routes = useNanoStore($edgeRoutes);
  const edgeStyle = useEdgeStyle();
  // Selected only to re-render on viewport changes: during an auto-pan or a
  // zoom with the pointer still, neither group store changes.
  useReactFlowStore((state) => state.transform);
  const edges = useReactFlowStore((state) => state.edges);
  const storeApi = useStoreApi();
  const { screenToFlowPosition } = useReactFlow();

  if (drag === null) {
    return null;
  }

  const opacity = proximity
    ? groupPreviewOpacity({
        distance: proximity.distance,
        snapped: proximity.snapped,
        params,
      })
    : 0;
  const existing = new Set(edges.map((edge) => edge.id));
  const nodeLookup = storeApi.getState().nodeLookup;
  const orthogonal = edgeStyle === "orthogonal";

  const endpoint = (
    nodeId: string,
    handleId: string,
    side: "source" | "target"
  ) => {
    const node = nodeLookup.get(nodeId);
    const seat = findSeat(node, handleId, side);
    return node && seat
      ? handleCentre(node.internals.positionAbsolute, seat)
      : null;
  };

  const groupWireRoute = routes[GROUP_WIRE_ROUTE_ID];
  const groupWireD = orthogonal
    ? groupWireRoute
      ? roundedPath(groupWireRoute.points, RADIUS)
      : null
    : curve(
        { x: drag.origin.x + GROUP_SOCKET_OVERHANG_PX, y: drag.origin.y },
        screenToFlowPosition(drag.pointer)
      );

  const previews: {
    key: string;
    d: string;
    socket: NodeSocketModality | undefined;
  }[] = [];
  if (proximity) {
    const targetEnd = endpoint(
      proximity.target.nodeId,
      proximity.target.handleId,
      "target"
    );
    for (const connection of proximity.connections) {
      if (existing.has(futureEdgeId(connection))) {
        continue;
      }
      const key = `${connection.source}:${connection.sourceHandle}`;
      const socket = socketFor?.(connection.source, connection.sourceHandle);
      if (orthogonal) {
        const route = routes[`${GROUP_PREVIEW_ROUTE_PREFIX}${key}`];
        if (route) {
          previews.push({
            key,
            d: roundedPath(route.points, RADIUS),
            socket,
          });
        }
      } else {
        const sourceEnd = endpoint(
          connection.source,
          connection.sourceHandle,
          "source"
        );
        if (sourceEnd && targetEnd) {
          previews.push({ key, d: curve(sourceEnd, targetEnd), socket });
        }
      }
    }
  }

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 size-px overflow-visible"
    >
      {groupWireD && !proximity?.snapped ? (
        <g data-slot="group-wire" opacity={1 - opacity}>
          <Wire d={groupWireD} />
        </g>
      ) : null}
      <g data-slot="group-previews" opacity={opacity}>
        <AnimatePresence initial={false}>
          {previews.map((preview) => (
            <motion.g
              animate={{ opacity: 1 }}
              data-slot="group-preview"
              exit={{ opacity: 0 }}
              initial={{ opacity: 0 }}
              key={preview.key}
              // `feedback`: a state tint, here the target changing.
              // `MotionProvider` makes it instant under reduce motion.
              transition={{
                duration: MOTION_MS.feedback / 1000,
                ease: MOTION_EASE.move,
              }}
            >
              <Wire d={preview.d} socket={preview.socket} />
            </motion.g>
          ))}
        </AnimatePresence>
      </g>
    </svg>
  );
}
