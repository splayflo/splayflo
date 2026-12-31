import {
  CAMERA_NEEDS_DEPTH,
  DEPTH_ISSUE_TEXT,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type { DepthIssue } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/**
 * What the status line, the node's state and a refused render all say when the
 * camera moves and no depth map is usable: the spec's words, then the wired
 * map's reason when there is one, joined by a full stop (spec, "Messages").
 * With one scene layer a map is wired and the layer count is the reason, so
 * that reason stands alone: asking for a depth map would be wrong.
 */
export function cameraNeedsDepthText(depthIssue: DepthIssue | null): string {
  if (depthIssue === null) {
    return CAMERA_NEEDS_DEPTH;
  }
  if (depthIssue === "oneLayer") {
    return DEPTH_ISSUE_TEXT.oneLayer;
  }
  return `${CAMERA_NEEDS_DEPTH}. ${DEPTH_ISSUE_TEXT[depthIssue]}`;
}
