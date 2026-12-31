import type { ImageTransitionScene } from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";
import { createImageTransitionScene } from "./createImageTransitionScene";

/** Keeps user order/settings and appends newly connected sources in wire order. */
export function reconcileImageTransitionScene(
  scene: ImageTransitionScene,
  ids: readonly string[]
): ImageTransitionScene {
  const available = new Set(ids);
  const order = [
    ...scene.order.filter((id) => available.has(id)),
    ...ids.filter((id) => !scene.order.includes(id)),
  ];
  const defaults = createImageTransitionScene(order);
  return {
    ...scene,
    order: [...new Set(order)],
    shots: Object.fromEntries(
      defaults.order.map((id) => [id, scene.shots[id] ?? defaults.shots[id]])
    ),
  };
}
