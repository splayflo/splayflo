import { depthAspectsMatch } from "@/components/NodeUI/presets/depthMap/depthAspectsMatch";
import {
  MIN_VISIBLE_DEPTH_PIXELS,
  OPAQUE_ALPHA,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  DepthIssue,
  ParallaxSize,
  PixelBox,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { depthFactors } from "@/components/NodeUI/presets/ParallaxScene/utils/depthFactors";
import { measureVisibleDepth } from "@/components/NodeUI/presets/ParallaxScene/utils/measureVisibleDepth";
import { opaqueBounds } from "@/components/NodeUI/presets/ParallaxScene/utils/opaqueBounds";
import { resampleNearest } from "@/components/NodeUI/presets/ParallaxScene/utils/resampleNearest";

export type AnalyzedRow =
  | {
      kind: "layer";
      otherShape: boolean;
      /** One alpha value per pixel at `alphaSize`; every painting-shaped layer is read at one size. */
      alpha: ArrayLike<number>;
      alphaSize: ParallaxSize;
    }
  | {
      kind: "object";
      alpha: ArrayLike<number>;
      alphaSize: ParallaxSize;
      /** Natural pixel size. */
      width: number;
      height: number;
    };

export type AnalyzedDepth =
  | {
      kind: "map";
      /** Decoded depth, 0 near … 255 far, one value per pixel at `size`. */
      values: ArrayLike<number>;
      size: ParallaxSize;
    }
  | { kind: "issue"; issue: DepthIssue };

export type SceneAnalysis = {
  /** Per row: an object's visible pixels in its own pixels; null for a layer. */
  visible: (PixelBox | null)[];
  /** Per row: a layer whose every pixel is opaque. */
  solid: boolean[];
  depthShares: (number | null)[] | null;
  depthIssue: DepthIssue | null;
};

function everyOpaque(alpha: ArrayLike<number>): boolean {
  return (
    alpha.length > 0 &&
    Array.prototype.every.call(alpha, (value) => value >= OPAQUE_ALPHA)
  );
}

/**
 * What the rows' pixels say: where each object's visible pixels are, which
 * layers are solid, and each painting-shaped layer's share from the depth
 * map, or why the map is not used. Objects and layers of another shape were
 * not in the painting, so the map measures neither.
 */
export function analyzeScene({
  painting,
  rows,
  depth,
  minVisiblePixels = MIN_VISIBLE_DEPTH_PIXELS,
}: {
  painting: ParallaxSize;
  rows: readonly AnalyzedRow[];
  depth: AnalyzedDepth | null;
  /** Tests on tiny images lower this. */
  minVisiblePixels?: number;
}): SceneAnalysis {
  const visible = rows.map((row) => {
    if (row.kind !== "object") {
      return null;
    }
    const box = opaqueBounds(
      row.alpha,
      row.alphaSize.width,
      row.alphaSize.height
    ) ?? { x: 0, y: 0, ...row.alphaSize };
    const scaleX = row.width / row.alphaSize.width;
    const scaleY = row.height / row.alphaSize.height;
    return {
      x: box.x * scaleX,
      y: box.y * scaleY,
      width: box.width * scaleX,
      height: box.height * scaleY,
    };
  });
  const solid = rows.map(
    (row) => row.kind === "layer" && everyOpaque(row.alpha)
  );
  const without = (issue: DepthIssue | null): SceneAnalysis => ({
    visible,
    solid,
    depthShares: null,
    depthIssue: issue,
  });
  if (depth === null) {
    return without(null);
  }
  if (depth.kind === "issue") {
    return without(depth.issue);
  }
  if (
    !depthAspectsMatch(
      depth.size.width,
      depth.size.height,
      painting.width,
      painting.height
    )
  ) {
    return without("shape");
  }
  const analysis = rows.find(
    (row) => row.kind === "layer" && !row.otherShape
  )?.alphaSize;
  if (!analysis) {
    return without("flat");
  }
  const values = resampleNearest(depth.values, depth.size, analysis);
  const shares = depthFactors(
    measureVisibleDepth(
      rows.map((row) =>
        row.kind === "layer" && !row.otherShape ? row.alpha : null
      ),
      values,
      minVisiblePixels
    )
  );
  if (shares !== null) {
    return { visible, solid, depthShares: shares, depthIssue: null };
  }
  // One layer gives the map nothing to set apart: the reason is the scene, not the map.
  const layers = rows.filter((row) => row.kind === "layer").length;
  return without(layers === 1 ? "oneLayer" : "flat");
}
