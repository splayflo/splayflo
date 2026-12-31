import { decodeDepthPixels } from "@/components/NodeUI/presets/depthMap/decodeDepthPixels";
import type { DepthConvention } from "@/components/NodeUI/presets/depthMap/types";
import { ANALYSIS_LONG_SIDE_PX } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  DepthIssue,
  LoadedRow,
  LoadedScene,
  ParallaxSize,
  SceneBitmap,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { channelOf } from "@/components/NodeUI/presets/ParallaxScene/utils/channelOf";
import { fitLongSide } from "@/components/NodeUI/presets/ParallaxScene/utils/fitLongSide";
import {
  type AnalyzedDepth,
  type AnalyzedRow,
  analyzeScene,
} from "./analyzeScene";

export type SceneSource = {
  /** The wire's edge id. */
  key: string;
  /** 1-based wire rank. */
  index: number;
  name: string;
  kind: "layer" | "object";
  otherShape: boolean;
  image: SceneBitmap;
};

/** RGBA pixels of the image drawn at `size`. */
export type ReadPixels = (
  image: CanvasImageSource,
  size: ParallaxSize
) => Uint8ClampedArray;

function readPixelsWithCanvas(
  image: CanvasImageSource,
  size: ParallaxSize
): Uint8ClampedArray {
  const canvas =
    typeof OffscreenCanvas === "undefined"
      ? null
      : new OffscreenCanvas(size.width, size.height);
  const context =
    canvas?.getContext("2d", { willReadFrequently: true }) ?? null;
  if (!context) {
    throw new Error("This browser cannot read image pixels");
  }
  context.drawImage(image, 0, 0, size.width, size.height);
  return context.getImageData(0, 0, size.width, size.height).data;
}

/** Which way a depth map failed, from `decodeDepthPixels`'s refusal. */
function depthIssueOf(error: unknown): DepthIssue {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("Spectral palette")) {
    return "notSpectral";
  }
  if (message.includes("grayscale depth map")) {
    return "notGray";
  }
  return "unreadable";
}

/**
 * Reads what the decoded images' pixels say and returns the scene the card,
 * the editor and the export draw. Every painting-shaped layer is read at one
 * analysis size, so the depth map can be measured against all of them; a
 * depth map that cannot be used never fails the scene, it comes back as
 * `depthIssue`.
 */
export function loadScene(
  {
    painting,
    rows,
    depth,
    convention,
  }: {
    painting: ParallaxSize;
    rows: readonly SceneSource[];
    depth: SceneBitmap | null;
    convention: DepthConvention;
  },
  readPixels: ReadPixels = readPixelsWithCanvas
): LoadedScene {
  const analysisSize = fitLongSide(painting, ANALYSIS_LONG_SIDE_PX);
  const analyzed = rows.map((row): AnalyzedRow => {
    const own = { width: row.image.width, height: row.image.height };
    if (row.kind === "layer") {
      const alphaSize = row.otherShape
        ? fitLongSide(own, ANALYSIS_LONG_SIDE_PX)
        : analysisSize;
      return {
        kind: "layer",
        otherShape: row.otherShape,
        alpha: channelOf(readPixels(row.image, alphaSize), 3),
        alphaSize,
      };
    }
    const alphaSize = fitLongSide(own, ANALYSIS_LONG_SIDE_PX);
    return {
      kind: "object",
      alpha: channelOf(readPixels(row.image, alphaSize), 3),
      alphaSize,
      ...own,
    };
  });
  let analyzedDepth: AnalyzedDepth | null = null;
  if (depth) {
    try {
      const size = { width: depth.width, height: depth.height };
      // At the map's own size: a blended palette color at an edge can read
      // as another depth.
      const decoded = decodeDepthPixels(readPixels(depth, size), convention);
      analyzedDepth = { kind: "map", values: channelOf(decoded, 0), size };
    } catch (error) {
      analyzedDepth = { kind: "issue", issue: depthIssueOf(error) };
    }
  }
  const result = analyzeScene({
    painting,
    rows: analyzed,
    depth: analyzedDepth,
  });
  return {
    painting,
    rows: rows.map((row, index): LoadedRow => {
      const base = {
        key: row.key,
        index: row.index,
        name: row.name,
        image: row.image,
      };
      const read = analyzed[index];
      if (row.kind === "layer") {
        return {
          ...base,
          kind: "layer",
          otherShape: row.otherShape,
          solid: result.solid[index] ?? false,
          alpha: read?.alpha ?? new Uint8ClampedArray(0),
          alphaSize: read?.alphaSize ?? { width: 1, height: 1 },
        };
      }
      return {
        ...base,
        kind: "object",
        visible: result.visible[index] ?? {
          x: 0,
          y: 0,
          width: row.image.width,
          height: row.image.height,
        },
        alpha: read?.alpha ?? new Uint8ClampedArray(0),
        alphaSize: read?.alphaSize ?? { width: 1, height: 1 },
      };
    }),
    depthShares: result.depthShares,
    depthIssue: result.depthIssue,
  };
}
