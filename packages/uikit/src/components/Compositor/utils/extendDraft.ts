import { PEN_STEP_SCREEN_PX } from "@/components/Compositor/constants";
import type {
  CompositionPoint,
  DraftShape,
} from "@/components/Compositor/types";

export function extendDraft(
  draft: DraftShape,
  point: CompositionPoint,
  scale: number
): DraftShape {
  if (draft.tool !== "pen") {
    return { ...draft, current: point };
  }
  const lastX = draft.points.at(-2) ?? draft.start.x;
  const lastY = draft.points.at(-1) ?? draft.start.y;
  if (
    Math.hypot(point.x - lastX, point.y - lastY) * scale <
    PEN_STEP_SCREEN_PX
  ) {
    return draft;
  }
  return {
    ...draft,
    current: point,
    points: [...draft.points, point.x, point.y],
  };
}
