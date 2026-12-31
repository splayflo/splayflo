import { DEPTH_SCENE_MAX_DPR } from "./constants";
import type { SceneLayout, Size } from "./types";

/** The drawing buffer for a layout: device pixels up to the limit, never above the picture's own width. */
export function renderSize(
  layout: SceneLayout,
  picture: Size,
  devicePixelRatio: number
): Size {
  const width = Math.max(
    1,
    Math.min(
      picture.width,
      Math.round(layout.width * Math.min(devicePixelRatio, DEPTH_SCENE_MAX_DPR))
    )
  );
  return {
    width,
    height: Math.max(1, Math.round((width * picture.height) / picture.width)),
  };
}
