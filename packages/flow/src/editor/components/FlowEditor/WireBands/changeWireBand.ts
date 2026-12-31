import { readWireBands } from "@splayflo/uikit";
import type { Edge, XYPosition } from "@xyflow/react";

/** Apply to current edges so a drag never restores a wire deleted meanwhile. */
export function changeWireBand(
  edges: Edge[],
  id: string,
  position: XYPosition | null
): Edge[] {
  return edges.map((edge) => {
    const bands = readWireBands(edge.data?.wireBands);
    if (!bands.some((band) => band.id === id)) {
      return edge;
    }
    const wireBands = position
      ? bands.map((band) => (band.id === id ? { ...band, ...position } : band))
      : bands.filter((band) => band.id !== id);
    const data = { ...edge.data };
    if (wireBands.length) {
      data.wireBands = wireBands;
    } else {
      Reflect.deleteProperty(data, "wireBands");
    }
    return { ...edge, data };
  });
}
