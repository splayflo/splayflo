import { useStore as useNanoStore } from "@nanostores/react";
import { getBezierPath, useStore } from "@xyflow/react";
import { $socketZoneSettling } from "@/components/NodeUI/SocketGravity/SocketZones/state";
import { $wireBandPreview } from "@/stores/wireBandPreview";
import {
  parsePathPoints,
  pointAtDistanceAlongPolyline,
  polylineBounds,
  polylineLength,
} from "@/utils/polyline";
import { curvedBandPath } from "@/utils/wireBands/curvedBandPath";
import { readWireBands } from "@/utils/wireBands/readWireBands";
import { useAnimationPack } from "../animationPacks/useAnimationPack";
import type { FlowEdgeProps } from "./FlowEdge.types";
import { FlowEdgeWire } from "./FlowEdgeWire";
import { findSeat } from "./findSeat";
import { seatCentre } from "./seatCentre";

/**
 * A bezier between socket centers, or joined beziers through the wire's bands.
 * A held band's preview reshapes the curve without saving intermediate moves.
 * Socket measurements put both routing styles on the same actual endpoints.
 */
export function CurvedFlowEdge({
  id,
  source,
  target,
  sourceHandleId,
  targetHandleId,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
  deletable,
  socket,
}: FlowEdgeProps) {
  const { edge } = useAnimationPack();
  const bandPreview = useNanoStore($wireBandPreview);
  const bands = readWireBands(data?.wireBands, bandPreview);
  const sourceSeat = useStore((state) =>
    findSeat(state.nodeLookup.get(source), sourceHandleId, "source")
  );
  const targetSeat = useStore((state) =>
    findSeat(state.nodeLookup.get(target), targetHandleId, "target")
  );
  const settling = useNanoStore($socketZoneSettling, { keys: [id] })[id];
  const from =
    settling?.side === "source"
      ? settling.point
      : seatCentre({ x: sourceX, y: sourceY }, sourcePosition, sourceSeat);
  const to =
    settling?.side === "target"
      ? settling.point
      : seatCentre({ x: targetX, y: targetY }, targetPosition, targetSeat);
  const [directPath, directX, directY] = getBezierPath({
    sourceX: from.x,
    sourceY: from.y,
    targetX: to.x,
    targetY: to.y,
    sourcePosition,
    targetPosition,
  });
  const edgePath = bands.length ? curvedBandPath(from, to, bands) : directPath;
  const points = parsePathPoints(edgePath);
  const midpoint = bands.length
    ? pointAtDistanceAlongPolyline(points, polylineLength(points) / 2)
    : null;
  const bounds = polylineBounds(points);
  // Half the span plus the spotlight radius: a bezier bulges outside the box
  // its endpoints describe, and a mask cropped to that box clips the glow.
  const glowPad =
    (edge.kind === "glow" ? edge.spotlight.radius : 0) +
    Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) / 2 +
    40;

  return (
    <FlowEdgeWire
      deletable={deletable}
      edgePath={edgePath}
      id={id}
      labelX={midpoint?.x ?? directX}
      labelY={midpoint?.y ?? directY}
      maskBounds={{
        x: bounds.x - glowPad,
        y: bounds.y - glowPad,
        width: bounds.w + glowPad * 2,
        height: bounds.h + glowPad * 2,
      }}
      selected={selected}
      sliceMarked={data?.sliceMarked}
      socket={socket}
      state={data?.state ?? "idle"}
    />
  );
}
