import {
  cameraNeedsDepth,
  cameraNeedsDepthText,
  type LoadedScene,
  type SceneFrame,
} from "@splayflo/uikit";

/**
 * What keeps Render off once the scene has loaded (spec, "Messages"): the
 * camera moves and no depth map is usable, with the wired map's reason after
 * the words. Null while the camera may move.
 */
export function cameraBlockText(
  scene: LoadedScene,
  frame: SceneFrame
): string | null {
  if (!cameraNeedsDepth(frame)) {
    return null;
  }
  return cameraNeedsDepthText(scene.depthIssue);
}
