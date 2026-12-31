import type {
  CameraKey,
  FrameView,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/**
 * Where the camera points, in degrees, as the Camera panel shows it: pan is
 * the angle the aim point's sideways shift makes at the focal length (right
 * is positive), tilt the same for its upward shift (up is positive).
 */
export function cameraDegrees(
  key: CameraKey,
  view: FrameView
): { pan: number; tilt: number } {
  const { painting, focal } = view;
  const toDegrees = 180 / Math.PI;
  return {
    pan: Math.atan((key.aimX * painting.width) / focal) * toDegrees,
    tilt: -Math.atan((key.aimY * painting.height) / focal) * toDegrees,
  };
}
