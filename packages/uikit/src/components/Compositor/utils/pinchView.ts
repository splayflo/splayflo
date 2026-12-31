import { ZOOM_MAX, ZOOM_MIN } from "@/components/Compositor/constants";
import type {
  CompositionPoint,
  StageView,
} from "@/components/Compositor/types";

export function pinchView(
  start: StageView,
  startA: CompositionPoint,
  startB: CompositionPoint,
  nowA: CompositionPoint,
  nowB: CompositionPoint
): StageView {
  const startDistance = Math.hypot(startB.x - startA.x, startB.y - startA.y);
  const nowDistance = Math.hypot(nowB.x - nowA.x, nowB.y - nowA.y);
  const factor = startDistance === 0 ? 1 : nowDistance / startDistance;
  const scale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, start.scale * factor));
  const startMid = {
    x: (startA.x + startB.x) / 2,
    y: (startA.y + startB.y) / 2,
  };
  const nowMid = { x: (nowA.x + nowB.x) / 2, y: (nowA.y + nowB.y) / 2 };
  const world = {
    x: (startMid.x - start.x) / start.scale,
    y: (startMid.y - start.y) / start.scale,
  };
  return {
    scale,
    x: nowMid.x - world.x * scale,
    y: nowMid.y - world.y * scale,
  };
}
