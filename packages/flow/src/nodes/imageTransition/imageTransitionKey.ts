import {
  IMAGE_TRANSITION_RENDER_VERSION,
  IMAGE_TRANSITION_SETTINGS,
  type ImageTransitionScene,
  imageTransitionPairKey,
  imageTransitionTimeline,
} from "@splayflo/uikit";
import { fingerprintText } from "@/utils/fingerprintText";
import type { ImageTransitionInput } from "./types";

/** Only active picture settings count; filenames and abandoned pairs do not. */
export function imageTransitionKey(
  scene: ImageTransitionScene,
  images: readonly ImageTransitionInput[]
): string {
  return fingerprintText(
    JSON.stringify({
      version: IMAGE_TRANSITION_RENDER_VERSION,
      video: scene.video,
      loop: scene.loop === true,
      shots: scene.order.map((id) => ({
        id,
        asset: images.find((image) => image.id === id)?.image.assetId,
        shot: scene.shots[id],
      })),
      transitions: imageTransitionTimeline(scene)
        .filter((segment) => segment.kind === "transition")
        .map(
          ({ from, to }) =>
            scene.transitions[imageTransitionPairKey(from, to)] ??
            IMAGE_TRANSITION_SETTINGS
        ),
    })
  );
}
