import {
  IMAGE_TRANSITION_SETTINGS,
  IMAGE_TRANSITION_SHOT,
} from "@/components/NodeUI/presets/ImageTransition/constants";
import type {
  ImageTransitionScene,
  ImageTransitionSegment,
} from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";
import { imageTransitionPairKey } from "./imageTransitionPairKey";

export function imageTransitionTimeline(
  scene: ImageTransitionScene
): ImageTransitionSegment[] {
  const segments: ImageTransitionSegment[] = [];
  let time = 0;
  for (const [index, id] of scene.order.entries()) {
    const shot = scene.shots[id] ?? IMAGE_TRANSITION_SHOT;
    segments.push({
      kind: "image",
      from: id,
      to: id,
      start: time,
      end: time + shot.hold,
    });
    time += shot.hold;
    const next =
      scene.order[index + 1] ?? (scene.loop ? scene.order[0] : undefined);
    if (next !== undefined) {
      const transition =
        scene.transitions[imageTransitionPairKey(id, next)] ??
        IMAGE_TRANSITION_SETTINGS;
      segments.push({
        kind: "transition",
        from: id,
        to: next,
        start: time,
        end: time + transition.duration,
      });
      time += transition.duration;
    }
  }
  return segments;
}
