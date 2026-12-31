import { readWireBands } from "@splayflo/uikit/canvas-domain";
import type { Edge, XYPosition } from "@xyflow/react";

/** Pasted ties belong only to the pasted wires and move with their copied nodes. */
export function remapWireBands(
  edges: Edge[],
  delta: XYPosition,
  idFactory: () => string
): Edge[] {
  const ids = new Map<string, string>();
  return edges.map((edge) => {
    const bands = readWireBands(edge.data?.wireBands);
    if (!bands.length) {
      return edge;
    }
    const wireBands = bands.map((band) => {
      let id = ids.get(band.id);
      if (!id) {
        id = idFactory();
        ids.set(band.id, id);
      }
      return { ...band, id, x: band.x + delta.x, y: band.y + delta.y };
    });
    return { ...edge, data: { ...edge.data, wireBands } };
  });
}
