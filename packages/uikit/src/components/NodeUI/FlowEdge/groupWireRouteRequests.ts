import type {
  GroupWireConnection,
  GroupWireEnd,
} from "@/stores/groupWireTypes";
import type { Point } from "@/utils/bezier";
import type { RouteRequest } from "@/utils/routing";
import { futureEdgeId } from "./futureEdgeId";
import {
  GROUP_CURSOR_ROUTE_ID,
  GROUP_PREVIEW_ROUTE_PREFIX,
  GROUP_WIRE_ROUTE_ID,
} from "./groupWire.constants";

export type GroupWireRouteInput = {
  origin: Point;
  /** The frame id, or `GROUP_ORIGIN_ROUTE_ID` for a temporary group. */
  originRouteId: string;
  /** The cursor in flow coordinates. */
  cursor: Point;
  proximity: {
    target: GroupWireEnd;
    snapped: boolean;
    connections: readonly GroupWireConnection[];
  } | null;
  existingEdgeIds: ReadonlySet<string>;
  handleCentreOf: (
    nodeId: string,
    handleId: string,
    side: "source" | "target"
  ) => Point | null;
};

/**
 * Route requests for a group drag, added to `EdgeRoutePublisher`'s batch.
 * Before the snap the group wire and the previews are transient; at the snap
 * the group wire goes and each preview routes under its future edge's id, so
 * the release changes nothing. A connection whose edge already exists gets no
 * preview: a second settled route with the same key would be spread apart
 * from the real edge by the router's nudge step.
 */
export function groupWireRouteRequests(
  input: GroupWireRouteInput
): RouteRequest[] {
  const requests: RouteRequest[] = [];
  const snapped = input.proximity?.snapped === true;
  if (!snapped) {
    requests.push({
      id: GROUP_WIRE_ROUTE_ID,
      source: {
        point: input.origin,
        side: "right",
        nodeId: input.originRouteId,
      },
      target: {
        point: input.cursor,
        side: "left",
        nodeId: GROUP_CURSOR_ROUTE_ID,
      },
      transient: true,
    });
  }
  const proximity = input.proximity;
  if (proximity === null) {
    return requests;
  }
  const targetPoint = input.handleCentreOf(
    proximity.target.nodeId,
    proximity.target.handleId,
    "target"
  );
  if (targetPoint === null) {
    return requests;
  }
  for (const connection of proximity.connections) {
    const edgeId = futureEdgeId(connection);
    if (input.existingEdgeIds.has(edgeId)) {
      continue;
    }
    const sourcePoint = input.handleCentreOf(
      connection.source,
      connection.sourceHandle,
      "source"
    );
    if (sourcePoint === null) {
      continue;
    }
    requests.push({
      id: `${GROUP_PREVIEW_ROUTE_PREFIX}${connection.source}:${connection.sourceHandle}`,
      source: { point: sourcePoint, side: "right", nodeId: connection.source },
      target: { point: targetPoint, side: "left", nodeId: connection.target },
      ...(snapped ? { sortKey: edgeId } : { transient: true }),
    });
  }
  return requests;
}
