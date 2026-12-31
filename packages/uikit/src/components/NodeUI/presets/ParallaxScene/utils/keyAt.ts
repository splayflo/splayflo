import type {
  CameraKey,
  SceneCamera,
  SceneMoment,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** The camera's keyframe at a moment. */
export function keyAt(camera: SceneCamera, at: SceneMoment): CameraKey {
  return at === "start" ? camera.start : camera.end;
}
