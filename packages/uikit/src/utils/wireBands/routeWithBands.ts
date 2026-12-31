import { routeAll } from "@/utils/routing/routeAll";
import type {
  Endpoint,
  Rect,
  RoutedPath,
  RouteRequest,
  RoutingOptions,
} from "@/utils/routing/types";

/** Route each interval as a pinned leg, so nudging cannot move a hand-placed tie. */
export function routeWithBands(
  requests: RouteRequest[],
  cards: Map<string, Rect>,
  options: RoutingOptions
): Map<string, RoutedPath> {
  if (!requests.some((request) => request.bands?.length)) {
    return routeAll(requests, cards, options);
  }
  const legs: RouteRequest[] = [];
  const ids = new Map<string, string[]>();
  for (const request of requests) {
    let source = request.source;
    const parts: string[] = [];
    for (const [index, band] of (request.bands ?? []).entries()) {
      const id = JSON.stringify([request.id, "band", index]);
      const point = { x: band.x, y: band.y + band.offset };
      const target: Endpoint = { point, nodeId: id, side: "left" };
      legs.push({ ...request, bands: undefined, id, source, target });
      parts.push(id);
      source = { ...target, side: "right" };
    }
    legs.push({ ...request, bands: undefined, source });
    parts.push(request.id);
    ids.set(request.id, parts);
  }
  const solved = routeAll(legs, cards, options);
  const routes = new Map<string, RoutedPath>();
  for (const [id, parts] of ids) {
    const result: RoutedPath = { points: [], degraded: false };
    for (const part of parts) {
      const leg = solved.get(part);
      if (!leg) {
        continue;
      }
      result.points.push(
        ...(result.points.length ? leg.points.slice(1) : leg.points)
      );
      result.degraded ||= leg.degraded;
    }
    routes.set(id, result);
  }
  return routes;
}
