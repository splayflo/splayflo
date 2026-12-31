import { MathUtils, type PerspectiveCamera, type Vector3 } from "three";
import { clampModelView } from "./clampModelView";
import { MODEL_FRAME_HEIGHT_MM } from "./constants";
import type { ModelView } from "./types";

/**
 * The view a camera shows: its azimuth and elevation around `target` (azimuth 0
 * on +Z, a positive azimuth toward +X) and the lens its field of view stands
 * for. The inverse of `viewCamera`.
 */
export function viewOfCamera(
  camera: PerspectiveCamera,
  target: Vector3
): ModelView {
  const offset = camera.position.clone().sub(target);
  const distance = offset.length() || 1;
  const lens =
    MODEL_FRAME_HEIGHT_MM / (2 * Math.tan(MathUtils.degToRad(camera.fov) / 2));
  return clampModelView({
    azimuth: MathUtils.radToDeg(Math.atan2(offset.x, offset.z)),
    elevation: MathUtils.radToDeg(
      Math.asin(MathUtils.clamp(offset.y / distance, -1, 1))
    ),
    lens,
  });
}
