import { IMAGE_TO_VIDEO_OPERATION } from "./constants";
import type { ModelCapabilities } from "./types";

/**
 * The one predicate the picker, the pre-run notice, and the route preflight
 * share. Keeping it in one place is what stops the three from disagreeing about
 * which wirings are offerable.
 */
export function acceptsImageInput(capabilities: ModelCapabilities): boolean {
  if (capabilities.path === "video") {
    return (
      capabilities.acceptsImageInput &&
      (capabilities.video?.operations.includes(IMAGE_TO_VIDEO_OPERATION) ??
        false)
    );
  }
  return capabilities.acceptsImageInput;
}
