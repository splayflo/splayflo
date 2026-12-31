import { CAMERA_CONTROLS_OPERATION } from "./constants";
import type { ModelCapabilities } from "./types";

/**
 * Whether a model can move the camera along a wired camera path. The picker,
 * the pre-run notice and the route preflight all ask this one predicate.
 */
export function supportsCameraControls(
  capabilities: ModelCapabilities
): boolean {
  return (
    capabilities.video?.operations.includes(CAMERA_CONTROLS_OPERATION) ?? false
  );
}
