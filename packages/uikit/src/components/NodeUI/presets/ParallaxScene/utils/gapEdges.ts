import { GAP_EDGE_SHARE } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  GapEdge,
  ParallaxSize,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

const EDGES: GapEdge[] = ["top", "bottom", "left", "right"];

/**
 * The frame edges an empty area lies along: each edge's share of empty pixels
 * on its own row or column, kept when it is more than `GAP_EDGE_SHARE` of the
 * emptiest edge's. A gap touching no edge is `inside`.
 */
export function gapEdges(
  rgba: ArrayLike<number>,
  size: ParallaxSize
): GapEdge[] {
  const { width, height } = size;
  const empty = (x: number, y: number) =>
    (rgba[(y * width + x) * 4 + 3] ?? 0) < 255;
  const counts = { top: 0, bottom: 0, left: 0, right: 0 };
  for (let x = 0; x < width; x++) {
    counts.top += empty(x, 0) ? 1 : 0;
    counts.bottom += empty(x, height - 1) ? 1 : 0;
  }
  for (let y = 0; y < height; y++) {
    counts.left += empty(0, y) ? 1 : 0;
    counts.right += empty(width - 1, y) ? 1 : 0;
  }
  const shares: Record<GapEdge, number> = {
    top: counts.top / width,
    bottom: counts.bottom / width,
    left: counts.left / height,
    right: counts.right / height,
    inside: 0,
  };
  const strongest = Math.max(...EDGES.map((edge) => shares[edge]));
  if (strongest === 0) {
    return ["inside"];
  }
  return EDGES.filter((edge) => shares[edge] > strongest * GAP_EDGE_SHARE);
}
