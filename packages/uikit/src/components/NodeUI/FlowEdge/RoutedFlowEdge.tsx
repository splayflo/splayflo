import { useStore as useNanoStore } from "@nanostores/react";
import { $edgeRoutes } from "@/stores/edgeRoutes";
import {
  pointAtDistanceAlongPolyline,
  polylineBounds,
  polylineLength,
} from "@/utils/polyline";
import { RADIUS, roundedPath } from "@/utils/routing";
import { useAnimationPack } from "../animationPacks/useAnimationPack";
import type { FlowEdgeProps } from "./FlowEdge.types";
import { FlowEdgeWire } from "./FlowEdgeWire";

/**
 * A wire drawn as the orthogonal route `EdgeRoutePublisher` solved for it.
 *
 * The geometry comes from the store, not from props: a routed path depends on
 * every card near it, so an edge whose own endpoints never moved still has to
 * redraw when a card it threads past does. Watching this edge's key alone is
 * what keeps that from re-rendering the whole canvas — subscribing to the
 * record re-rendered every wire whenever any one of them moved.
 */
export function RoutedFlowEdge({
  id,
  data,
  selected,
  deletable,
  socket,
}: FlowEdgeProps) {
  const { edge } = useAnimationPack();
  const route = useNanoStore($edgeRoutes, { keys: [id] })[id];
  const drawn = route?.points ?? [];
  const midpoint = pointAtDistanceAlongPolyline(
    drawn,
    polylineLength(drawn) / 2
  );
  const bounds = polylineBounds(drawn);
  const glowPad = (edge.kind === "glow" ? edge.spotlight.radius : 0) + 40;

  if (!route) {
    return null;
  }

  return (
    <FlowEdgeWire
      degraded={route.degraded}
      deletable={deletable}
      edgePath={roundedPath(drawn, RADIUS)}
      id={id}
      labelX={midpoint?.x ?? drawn[0]?.x ?? 0}
      labelY={midpoint?.y ?? drawn[0]?.y ?? 0}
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
