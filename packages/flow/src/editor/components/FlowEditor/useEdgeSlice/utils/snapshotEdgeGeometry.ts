import { parsePathPoints } from "@splayflo/uikit";
import type { EdgeGeometry } from "../types";

/**
 * One-shot read of every rendered edge's path geometry (flow coordinates),
 * flattened into polylines for slice hit-testing. Called once at gesture
 * start; edges cannot move mid-gesture, so the snapshot stays valid.
 */
export function snapshotEdgeGeometry(container: HTMLElement): EdgeGeometry {
  const geometry: EdgeGeometry = new Map();
  const groups = container.querySelectorAll(".react-flow__edge[data-id]");
  for (const group of groups) {
    const id = group.getAttribute("data-id");
    const d = group.querySelector(".react-flow__edge-path")?.getAttribute("d");
    if (!(id && d)) {
      continue;
    }
    const points = parsePathPoints(d);
    if (points.length < 2) {
      continue;
    }
    geometry.set(id, points);
  }
  return geometry;
}
