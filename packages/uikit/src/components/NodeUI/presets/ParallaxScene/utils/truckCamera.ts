import { POSITION_LIMIT } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  CameraKey,
  FrameView,
  ParallaxPoint,
  ParallaxSize,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/**
 * Slides the camera across by a drag so whatever sits `reference` meters in
 * front of it follows the pointer exactly; nearer things move more, farther
 * ones less. `delta` is in screen pixels over a picture drawn `box` large.
 * The drag in virtual painting pixels is `delta / box × base / zoom`; the
 * camera moves against it by `reference / focal` meters per pixel. The aim
 * and lens do not change, and the position stops at `POSITION_LIMIT`.
 */
export function truckCamera(
  key: CameraKey,
  delta: ParallaxPoint,
  box: ParallaxSize,
  view: FrameView,
  reference: number
): CameraKey {
  const { base, focal } = view;
  const meters = reference / focal;
  const x = key.x - ((delta.x / box.width) * base.width * meters) / key.zoom;
  const y = key.y + ((delta.y / box.height) * base.height * meters) / key.zoom;
  if (!(reference > 0 && Number.isFinite(x) && Number.isFinite(y))) {
    return { ...key };
  }
  return {
    ...key,
    x: Math.max(-POSITION_LIMIT, Math.min(POSITION_LIMIT, x)),
    y: Math.max(-POSITION_LIMIT, Math.min(POSITION_LIMIT, y)),
  };
}
