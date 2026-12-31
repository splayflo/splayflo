import type { CameraKey } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** The camera at eased progress `progress`: position and aim in a straight line, the lens by equal ratios so a push feels even. */
export function cameraKeyAt(
  start: CameraKey,
  end: CameraKey,
  progress: number
): CameraKey {
  const along = (from: number, to: number) => from + (to - from) * progress;
  return {
    x: along(start.x, end.x),
    y: along(start.y, end.y),
    z: along(start.z, end.z),
    aimX: along(start.aimX, end.aimX),
    aimY: along(start.aimY, end.aimY),
    zoom: start.zoom * (end.zoom / start.zoom) ** progress,
  };
}
