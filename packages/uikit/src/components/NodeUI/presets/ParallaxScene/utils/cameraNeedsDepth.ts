import type { SceneFrame } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** The camera is asked to move, but no depth map is usable to move it through. Pointing and lens work without one. */
export function cameraNeedsDepth(frame: SceneFrame): boolean {
  return (
    frame.cameraLocked &&
    [frame.camera.start, frame.camera.end].some(
      (key) => key.x !== 0 || key.y !== 0 || key.z !== 0
    )
  );
}
