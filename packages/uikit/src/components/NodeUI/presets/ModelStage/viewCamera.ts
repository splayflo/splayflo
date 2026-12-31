import { type Box3, MathUtils, PerspectiveCamera, Sphere } from "three";
import { MODEL_FIT_MARGIN, MODEL_FRAME_HEIGHT_MM } from "./constants";
import type { ModelView } from "./types";

/**
 * The camera for a view of a model: azimuth 0 on the +Z side looking at the
 * bounds' center, a positive azimuth turning toward +X, a positive elevation
 * rising. The field of view follows the lens (a 24 mm frame height), and the
 * distance puts the whole bounding sphere in frame, with a little margin, in
 * the tighter of the frame's two directions.
 */
export function viewCamera(
  view: ModelView,
  bounds: Box3,
  aspect: number
): PerspectiveCamera {
  const sphere = bounds.getBoundingSphere(new Sphere());
  const radius = Math.max(sphere.radius, 1e-6) * MODEL_FIT_MARGIN;
  const verticalFov = 2 * Math.atan(MODEL_FRAME_HEIGHT_MM / (2 * view.lens));
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * aspect);
  const distance = radius / Math.sin(Math.min(verticalFov, horizontalFov) / 2);
  const azimuth = MathUtils.degToRad(view.azimuth);
  const elevation = MathUtils.degToRad(view.elevation);
  const camera = new PerspectiveCamera(
    MathUtils.radToDeg(verticalFov),
    aspect,
    Math.max(distance - radius * 2, distance * 0.01),
    distance + radius * 2
  );
  camera.position
    .set(
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(azimuth) * Math.cos(elevation)
    )
    .multiplyScalar(distance)
    .add(sphere.center);
  camera.lookAt(sphere.center);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return camera;
}
