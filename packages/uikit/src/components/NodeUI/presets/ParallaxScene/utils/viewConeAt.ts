import type {
  CameraKey,
  FrameView,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/**
 * Seen from above, how far across the camera's frame reaches at world
 * distance `z`, in meters: the frame's left and right edges, which run out
 * from the camera's place along its aim and spread with a wider lens. Null
 * at or behind the camera.
 */
export function viewConeAt(
  view: Pick<FrameView, "painting" | "base" | "focal">,
  key: CameraKey,
  z: number
): { left: number; right: number } | null {
  const ahead = z - key.z;
  if (!(ahead > 0)) {
    return null;
  }
  const center = key.aimX * view.painting.width;
  const half = view.base.width / key.zoom / 2;
  const scale = ahead / view.focal;
  return {
    left: key.x + (center - half) * scale,
    right: key.x + (center + half) * scale,
  };
}
