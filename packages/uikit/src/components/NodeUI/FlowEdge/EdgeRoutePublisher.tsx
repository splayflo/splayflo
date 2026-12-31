import { useStore as useNanoStore } from "@nanostores/react";
import {
  type InternalNode,
  useReactFlow,
  useStore as useReactFlowStore,
} from "@xyflow/react";
import * as React from "react";
import { $socketZoneActive } from "@/components/NodeUI/SocketGravity/SocketZones/state";
import { publishEdgeRoutes, resetEdgeRoutes } from "@/stores/edgeRoutes";
import { type EdgeStyle, useEdgeStyle } from "@/stores/edgeStyle";
import { $gravitySnap } from "@/stores/gravitySnap";
import { $groupWireDrag } from "@/stores/groupWireDrag";
import { $groupWireProximity } from "@/stores/groupWireProximity";
import { $wireBandPreview } from "@/stores/wireBandPreview";
import { BEND, type Rect, type RouteRequest } from "@/utils/routing";
import { readWireBands } from "@/utils/wireBands/readWireBands";
import { routeWithBands } from "@/utils/wireBands/routeWithBands";
import { CONNECTION_PREVIEW_ID } from "./connectionPreview.constants";
import { futureEdgeId } from "./futureEdgeId";
import { GROUP_ORIGIN_ROUTE_ID } from "./groupWire.constants";
import { groupWireRouteRequests } from "./groupWireRouteRequests";
import { handleCentre } from "./handleCentre";
import { previewSocket } from "./previewSocket";
import { sameRouteSnapshot } from "./sameRouteSnapshot";

const ROUTING_OPTIONS = { bend: BEND, nudge: true, clip: true };

type Snapshot = {
  cards: Map<string, Rect>;
  requests: RouteRequest[];
  connecting: boolean;
};

/**
 * Solves every edge in one batch and writes `$edgeRoutes`. It renders nothing,
 * and that is the point — a selector over every node rect placed on the editor
 * body would re-render the whole canvas on every drag frame. Same shape as
 * `FlowAutosaveWatcher`.
 *
 * A routed path depends on every obstacle near it, not just its two endpoints,
 * and React Flow memoises edge components — so an edge whose endpoints did not
 * move never re-renders and would keep a stale path straight through a card that
 * did move. One snapshot, one solve, per layout change is what fixes that.
 *
 * In curved mode there is nothing to solve: `CurvedFlowEdge` builds its path
 * from its endpoints and bands, and React Flow draws the drag preview. Publishing an
 * empty map still runs so a switch back from orthogonal cannot flash stale
 * routes.
 */
export function EdgeRoutePublisher({
  additionalRequests,
}: {
  additionalRequests?: (
    nodes: ReadonlyMap<string, InternalNode>
  ) => readonly RouteRequest[];
} = {}): null {
  // A group drag does not change React Flow's store, so these subscriptions
  // are what re-render this component (and re-run the inline selector below)
  // on every pointer frame of a group drag.
  const groupDrag = useNanoStore($groupWireDrag);
  const bandPreview = useNanoStore($wireBandPreview);
  const groupProximity = useNanoStore($groupWireProximity);
  // Gravity catches a socket inside its own frame loop, which React Flow's
  // store does not see; this subscription re-runs the selector when it does.
  const gravitySnap = useNanoStore($gravitySnap);
  const zones = useNanoStore($socketZoneActive);
  const { screenToFlowPosition } = useReactFlow();
  const snapshot = useReactFlowStore<Snapshot>((state) => {
    const cards = new Map<string, Rect>();

    for (const [id, node] of state.nodeLookup) {
      const measured = node.measured;
      const abs = node.internals.positionAbsolute;

      // Unmeasured on first paint: excluded rather than contributing a phantom
      // 0x0 rect at the origin. The next pass routes around it correctly.
      if (
        typeof measured?.width !== "number" ||
        typeof measured?.height !== "number"
      ) {
        continue;
      }

      cards.set(id, {
        x: abs.x,
        y: abs.y,
        w: measured.width,
        h: measured.height,
      });
    }

    const requests: RouteRequest[] = [];

    for (const edge of state.edges) {
      const sourceNode = state.nodeLookup.get(edge.source);
      const targetNode = state.nodeLookup.get(edge.target);

      if (!(sourceNode && targetNode)) {
        continue;
      }

      const sourceHandle = sourceNode.internals.handleBounds?.source?.find(
        (h) => h.id === edge.sourceHandle
      );
      const targetHandle = targetNode.internals.handleBounds?.target?.find(
        (h) => h.id === edge.targetHandle
      );

      if (!(sourceHandle && targetHandle)) {
        continue;
      }

      // A committed orthogonal wire stays seated while the membrane settles.
      // Routing from the animated tip would re-route nearby wires every frame.
      requests.push({
        id: edge.id,
        bands: readWireBands(edge.data?.wireBands, bandPreview),
        source: {
          point: handleCentre(
            sourceNode.internals.positionAbsolute,
            sourceHandle
          ),
          side: "right",
          nodeId: edge.source,
        },
        target: {
          point: handleCentre(
            targetNode.internals.positionAbsolute,
            targetHandle
          ),
          side: "left",
          nodeId: edge.target,
        },
      });
    }

    requests.push(...(additionalRequests?.(state.nodeLookup) ?? []));

    if (state.connection.inProgress) {
      const fromNode = state.connection.fromNode;
      const fromHandle = state.connection.fromHandle;
      const fromIsSource = fromHandle.type === "source";
      const fromEndpoint = {
        point: handleCentre(fromNode.internals.positionAbsolute, fromHandle),
        nodeId: fromNode.id,
      };

      // Gravity catches the preview on the socket it will join. Zones keep
      // the preview under the pointer all the way to release.
      const settled = zones
        ? null
        : previewSocket({
            isValid: state.connection.isValid === true,
            toHandle: state.connection.toHandle,
            caught: gravitySnap,
            joinSide: fromIsSource ? "target" : "source",
            nodeOf: (nodeId) => state.nodeLookup.get(nodeId),
          });

      // `connection.pointer` is pane pixels — literally `clientX` minus the
      // container's left edge — so it has to come through the viewport
      // transform to be a flow coordinate. `connection.to` is not usable here:
      // it is the same pane-pixel value while free, but switches to flow
      // coordinates the moment React Flow snaps it to a handle.
      const [panX, panY, zoom] = state.transform;
      const cursor = {
        x: (state.connection.pointer.x - panX) / zoom,
        y: (state.connection.pointer.y - panY) / zoom,
      };

      // On a socket the preview is the exact wire that will be created.
      // Elsewhere it routes to the cursor itself, treated as a socket a wire
      // enters from the same side the real one would. A rubber band there
      // would be the only diagonal on an orthogonal canvas.
      const farEndpoint = settled
        ? { point: settled.point, nodeId: settled.nodeId }
        : { point: cursor, nodeId: CONNECTION_PREVIEW_ID };

      const source = fromIsSource
        ? { ...fromEndpoint, side: "right" as const }
        : { ...farEndpoint, side: "right" as const };
      const target = fromIsSource
        ? { ...farEndpoint, side: "left" as const }
        : { ...fromEndpoint, side: "left" as const };

      // On a socket the preview is a stand-in for a specific edge, so it
      // routes as that edge: same position in the batch order, same
      // toll, same spread. React Flow derives the id from the four endpoint
      // fields, so it is known before the edge exists. Without that, the wire
      // visibly re-routes the instant the pointer is released, which is the
      // confusion an always-orthogonal preview exists to remove.
      const settledId = settled
        ? futureEdgeId({
            source: source.nodeId,
            sourceHandle: fromIsSource ? fromHandle.id : settled.handleId,
            target: target.nodeId,
            targetHandle: fromIsSource ? settled.handleId : fromHandle.id,
          })
        : null;

      requests.push({
        id: CONNECTION_PREVIEW_ID,
        source,
        target,
        ...(settledId ? { sortKey: settledId } : { transient: true as const }),
      });
    }

    if (groupDrag) {
      requests.push(
        ...groupWireRouteRequests({
          origin: groupDrag.origin,
          originRouteId: groupDrag.originNodeId ?? GROUP_ORIGIN_ROUTE_ID,
          cursor: screenToFlowPosition(groupDrag.pointer),
          proximity: groupProximity,
          existingEdgeIds: new Set(state.edges.map((edge) => edge.id)),
          handleCentreOf: (nodeId, handleId, side) => {
            const node = state.nodeLookup.get(nodeId);
            const handle = node?.internals.handleBounds?.[side]?.find(
              (h) => h.id === handleId
            );
            return node && handle
              ? handleCentre(node.internals.positionAbsolute, handle)
              : null;
          },
        })
      );
    }

    return { cards, requests, connecting: state.connection.inProgress };
  }, sameRouteSnapshot);

  const edgeStyle = useEdgeStyle();
  const published = React.useRef<{
    snapshot: Snapshot;
    style: EdgeStyle;
  } | null>(null);
  const publish = React.useCallback(() => {
    if (
      published.current?.snapshot === snapshot &&
      published.current.style === edgeStyle
    ) {
      return;
    }
    published.current = { snapshot, style: edgeStyle };
    publishEdgeRoutes(
      edgeStyle === "orthogonal"
        ? routeWithBands(snapshot.requests, snapshot.cards, ROUTING_OPTIONS)
        : new Map()
    );
  }, [snapshot, edgeStyle]);

  // Only the handoff needs a solve in the layout phase. The native preview
  // unmounts here, so the committed route has to be ready for this paint.
  const wasConnecting = React.useRef(false);
  React.useLayoutEffect(() => {
    const released = wasConnecting.current && !snapshot.connecting;
    wasConnecting.current = snapshot.connecting;
    if (released) {
      publish();
    }
  }, [snapshot.connecting, publish]);
  React.useEffect(publish, [publish]);

  // Clear outgoing routes before an incoming canvas can publish its own.
  React.useLayoutEffect(
    () => () => {
      published.current = null;
      wasConnecting.current = false;
      resetEdgeRoutes();
    },
    []
  );

  return null;
}
