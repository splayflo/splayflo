import { CAMERA_MOVE_KIND } from "@/nodes/cameraMove/constants";
import { CAMERA_WORDS_IGNORED_NOTICE } from "./constants";

/**
 * A warning, never a block: with a Camera Path wired the node runs fal's
 * camera-controls, whose prompt rewrite drops camera words, so a Camera
 * Move's directions wired into the same node do nothing (test run 4,
 * 2026-10-13). `textSourceKinds` are the kinds of the nodes whose text
 * reaches this one.
 */
export function cameraWordsIgnoredNotice(input: {
  cameraWired: boolean;
  textSourceKinds: readonly string[];
}): string | null {
  return input.cameraWired && input.textSourceKinds.includes(CAMERA_MOVE_KIND)
    ? CAMERA_WORDS_IGNORED_NOTICE
    : null;
}
