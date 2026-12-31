import type { DepthConvention, SceneMove } from "@splayflo/uikit";
import { fingerprintText } from "@/utils/fingerprintText";
import { SCENE_RENDER_VERSION } from "./constants";
import type { SceneLayerInput, SceneObjectInput } from "./types";

/**
 * Names one render from its inputs alone, never from decoded pixels (spec,
 * "Render key"): per scene layer in wire order its asset, its shape mark and
 * its distance; per moving thing in wire order its asset and its settings;
 * the depth map and its colors; the whole move; and the render code's
 * version. Names do not count.
 */
export function sceneRenderKey({
  layers,
  objects,
  depth,
  move,
}: {
  layers: readonly SceneLayerInput[];
  objects: readonly SceneObjectInput[];
  depth: { assetId: string; convention: DepthConvention } | null;
  move: SceneMove;
}): string {
  const sceneLayers = layers.flatMap((input) =>
    input.image
      ? [
          {
            assetId: input.image.assetId,
            otherShape: input.otherShape,
            distance: input.settings.distance,
          },
        ]
      : []
  );
  const things = objects.flatMap((input) =>
    input.image
      ? [{ assetId: input.image.assetId, settings: input.settings }]
      : []
  );
  return fingerprintText(
    JSON.stringify({
      version: SCENE_RENDER_VERSION,
      layers: sceneLayers,
      objects: things,
      depth,
      move,
    })
  );
}
