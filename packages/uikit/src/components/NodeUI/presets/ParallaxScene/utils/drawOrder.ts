import type {
  FrameLayer,
  FrameObject,
  SceneFrame,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { cameraKeyAt } from "./cameraKeyAt";
import { type LayerMatrix, layerMatrix } from "./layerMatrix";
import { objectMatrix } from "./objectMatrix";
import { objectPlaceAt } from "./objectPlaceAt";

/** One scene layer or moving thing as drawn at a moment; `depth` is a thing's meters in front of the camera. */
export type DrawItem =
  | { kind: "layer"; row: FrameLayer; m: LayerMatrix }
  | { kind: "object"; row: FrameObject; m: LayerMatrix; depth: number };

/**
 * What a frame draws at eased progress `progress`, back to front, each with
 * its matrix in `frame.view.output` pixels. Layers and things are sorted
 * together by distance from the camera. Layers at one distance stack in wire
 * order, the first wired in front, and a thing at a layer's distance is drawn
 * in front of it. Whatever the camera has passed is left out.
 */
export function drawOrder(frame: SceneFrame, progress: number): DrawItem[] {
  const { view, camera } = frame;
  const key = cameraKeyAt(camera.start, camera.end, progress);
  // Back to front in wire order first, so the stable sort settles ties that way.
  const sorted: { item: DrawItem; depth: number }[] = [];
  for (const row of [...frame.layers].reverse()) {
    const m = layerMatrix({
      view,
      image: { width: row.image.width, height: row.image.height },
      otherShape: row.otherShape,
      distance: row.distance,
      key,
    });
    if (m) {
      sorted.push({
        item: { kind: "layer", row, m },
        depth: row.distance - key.z,
      });
    }
  }
  for (const row of [...frame.objects].reverse()) {
    const place = objectPlaceAt(row.start, row.end, progress);
    const m = objectMatrix({
      view,
      visible: row.visible,
      place,
      size: row.size,
      key,
    });
    if (m) {
      const depth = place.z - key.z;
      sorted.push({ item: { kind: "object", row, m, depth }, depth });
    }
  }
  sorted.sort((one, other) => other.depth - one.depth);
  return sorted.map(({ item }) => item);
}
