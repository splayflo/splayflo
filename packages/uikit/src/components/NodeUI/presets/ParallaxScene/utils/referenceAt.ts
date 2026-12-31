import type {
  CameraKey,
  ParallaxPoint,
  SceneFrame,
  SceneMoment,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { layerUnderPoint } from "./layerUnderPoint";
import { momentProgress } from "./momentProgress";

/**
 * The depth from camera `key` of the scene layer under `point` (fractions of
 * the picture) at a moment: the layer a truck or a push keeps steady. Null
 * when the camera has passed every layer.
 */
export function referenceAt(
  frame: SceneFrame,
  at: SceneMoment,
  point: ParallaxPoint,
  key: CameraKey
): number | null {
  const layer = layerUnderPoint(frame, momentProgress(at), point);
  return layer ? layer.distance - key.z : null;
}
