import { PARALLAX_OUTPUT_SIZES } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  FrameLayer,
  FrameObject,
  LoadedScene,
  SceneFrame,
  SceneLayerSettings,
  SceneMove,
  SceneObjectSettings,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { defaultObject } from "./defaultObject";
import { frameView } from "./frameView";
import { resolveAspect } from "./resolveAspect";
import { resolveLayerDistances } from "./resolveLayerDistances";

/**
 * Everything a frame needs: the view (the export's size, the base frame and
 * the focal length), each scene layer's distance (set by hand, else the depth
 * map's, else the order's), each moving thing's size and two places (stored,
 * else its default), and the camera. The camera's position is locked when
 * the depth map gives no usable values.
 */
export function sceneFrame(
  scene: LoadedScene,
  settings: {
    layers: Readonly<Record<string, SceneLayerSettings>>;
    objects: Readonly<Record<string, SceneObjectSettings>>;
  },
  move: SceneMove
): SceneFrame {
  const output =
    PARALLAX_OUTPUT_SIZES[resolveAspect(move.aspect, scene.painting)][
      move.resolution
    ];
  const view = frameView(scene.painting, output, move.paintingLens);

  const layerRows = scene.rows.flatMap((row, index) =>
    row.kind === "layer" ? [{ row, index }] : []
  );
  const distances = resolveLayerDistances({
    shares: scene.depthShares
      ? layerRows.map(({ row, index }) =>
          row.otherShape ? null : (scene.depthShares?.[index] ?? null)
        )
      : null,
    overrides: layerRows.map(
      ({ row }) => settings.layers[row.key]?.distance ?? null
    ),
    nearest: move.nearest,
    farthest: move.farthest,
  });
  const layers = layerRows.map(({ row }, ordinal): FrameLayer => {
    const placed = distances[ordinal];
    return {
      ...row,
      distance: placed?.distance ?? move.nearest,
      distanceSource: placed?.source ?? "order",
    };
  });

  let objectOrdinal = 0;
  const objects = scene.rows.flatMap((row): FrameObject[] => {
    if (row.kind !== "object") {
      return [];
    }
    const fallback = defaultObject({
      visible: row.visible,
      view,
      nearest: move.nearest,
      farthest: move.farthest,
      ordinal: objectOrdinal,
    });
    objectOrdinal += 1;
    const stored = settings.objects[row.key];
    const start = stored?.start ?? fallback.place;
    return [
      {
        ...row,
        size: stored?.size ?? fallback.size,
        start,
        end: stored?.end ?? start,
      },
    ];
  });

  return {
    view,
    layers,
    objects,
    camera: move.camera,
    cameraLocked: scene.depthShares === null,
  };
}
