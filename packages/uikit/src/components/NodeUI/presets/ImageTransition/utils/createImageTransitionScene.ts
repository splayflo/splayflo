import { IMAGE_TRANSITION_SHOT } from "@/components/NodeUI/presets/ImageTransition/constants";
import type { ImageTransitionScene } from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";

export function createImageTransitionScene(
  ids: readonly string[]
): ImageTransitionScene {
  const order = [...new Set(ids)];
  return {
    version: 1,
    order,
    shots: Object.fromEntries(
      order.map((id) => [
        id,
        {
          ...IMAGE_TRANSITION_SHOT,
          start: { ...IMAGE_TRANSITION_SHOT.start },
          end: { ...IMAGE_TRANSITION_SHOT.end },
        },
      ])
    ),
    transitions: {},
    video: { fps: 30, resolution: "1080p" },
  };
}
