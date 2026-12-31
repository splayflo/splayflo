import type {
  CompositionPoint,
  StageView,
} from "@/components/Compositor/types";

export function worldToScreen(
  view: StageView,
  point: CompositionPoint
): CompositionPoint {
  return { x: point.x * view.scale + view.x, y: point.y * view.scale + view.y };
}
