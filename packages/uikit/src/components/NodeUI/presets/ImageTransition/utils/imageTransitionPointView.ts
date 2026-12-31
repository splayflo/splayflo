import type { ImageTransitionPoint } from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";

/** Zoom around a source-space anchor; clamp the inspection viewport to the image. */
export function imageTransitionPointView(
  view: { zoom: number; center: ImageTransitionPoint },
  requested: number,
  anchor: ImageTransitionPoint
) {
  const zoom = Math.max(1, Math.min(16, requested));
  const half = 0.5 / zoom;
  return {
    zoom,
    center: {
      x: Math.max(
        half,
        Math.min(
          1 - half,
          anchor.x + ((view.center.x - anchor.x) * view.zoom) / zoom
        )
      ),
      y: Math.max(
        half,
        Math.min(
          1 - half,
          anchor.y + ((view.center.y - anchor.y) * view.zoom) / zoom
        )
      ),
    },
  };
}
