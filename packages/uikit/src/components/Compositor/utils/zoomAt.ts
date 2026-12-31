import { ZOOM_MAX, ZOOM_MIN } from "@/components/Compositor/constants";
import type {
  CompositionPoint,
  StageView,
} from "@/components/Compositor/types";

export function zoomAt(
  view: StageView,
  screenPoint: CompositionPoint,
  factor: number
): StageView {
  const scale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, view.scale * factor));
  const ratio = scale / view.scale;
  return {
    scale,
    x: screenPoint.x - (screenPoint.x - view.x) * ratio,
    y: screenPoint.y - (screenPoint.y - view.y) * ratio,
  };
}
