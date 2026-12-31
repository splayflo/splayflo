import { readWireBands } from "@splayflo/uikit";
import type { Edge, XYPosition } from "@xyflow/react";

/** A small screen-space snap makes a straight channel attainable at any zoom. */
export function alignWireBand(
  edges: Edge[],
  id: string,
  point: XYPosition,
  tolerance: number
): XYPosition {
  let distance = tolerance;
  let y = point.y;
  for (const edge of edges) {
    const bands = readWireBands(edge.data?.wireBands);
    if (!bands.some((band) => band.id === id)) {
      continue;
    }
    for (const band of bands) {
      const delta = Math.abs(band.y - point.y);
      if (band.id !== id && delta < distance) {
        y = band.y;
        distance = delta;
      }
    }
  }
  return { x: point.x, y };
}
