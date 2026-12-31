import { LENS_ZOOM_RANGE } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type { CameraKey } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** Changes the lens by a factor (above 1 is longer), inside the lens range. Only the zoom changes. */
export function zoomCamera(key: CameraKey, factor: number): CameraKey {
  const zoom = key.zoom * factor;
  if (!(Number.isFinite(zoom) && factor > 0)) {
    return { ...key };
  }
  return {
    ...key,
    zoom: Math.max(LENS_ZOOM_RANGE.min, Math.min(LENS_ZOOM_RANGE.max, zoom)),
  };
}
