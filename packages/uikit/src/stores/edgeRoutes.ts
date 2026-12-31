import { map } from "nanostores";
import type { Point } from "@/utils/bezier";
import type { RoutedPath } from "@/utils/routing";

/**
 * Routed paths by edge id. A `map`, not an `atom`, and never persistent: routes
 * are derived state and must not outlive a reload.
 *
 * The map is what makes a subscriber able to watch one edge. An atom holds one
 * value, so every `FlowEdge` subscribing to it re-rendered whenever any single
 * route changed — drag one node and the whole canvas re-rendered.
 *
 * This lives in uikit because `FlowEdge` does. `packages/uikit` depends only on
 * `@splayflo/models` — never on `@splayflo/flow` — so a store in the flow
 * package is one `FlowEdge` could never import.
 */
export const $edgeRoutes = map<Record<string, RoutedPath>>({});

function samePoints(a: Point[], b: Point[]): boolean {
  if (a.length !== b.length) {
    return false;
  }

  for (let i = 0; i < a.length; i++) {
    if (a[i].x !== b[i].x || a[i].y !== b[i].y) {
      return false;
    }
  }

  return true;
}

/**
 * Write only the routes whose geometry actually changed, key by key.
 *
 * Both halves matter. Writing a key notifies only the subscribers watching that
 * key, so dragging one node re-renders its own wires instead of the canvas; and
 * the solver runs on layout changes that mostly leave geometry alone, so most
 * publishes have nothing to say and must say nothing.
 */
export function publishEdgeRoutes(next: Map<string, RoutedPath>): void {
  const prev = $edgeRoutes.get();

  for (const [id, route] of next) {
    const before = prev[id];

    if (
      before &&
      before.degraded === route.degraded &&
      samePoints(before.points, route.points)
    ) {
      continue;
    }

    $edgeRoutes.setKey(id, route);
  }

  for (const id of Object.keys(prev)) {
    if (!next.has(id)) {
      $edgeRoutes.setKey(id, undefined);
    }
  }
}

export function edgeRouteFor(id: string): RoutedPath | undefined {
  return $edgeRoutes.get()[id];
}

export function resetEdgeRoutes(): void {
  $edgeRoutes.set({});
}
