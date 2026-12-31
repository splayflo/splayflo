import type {
  CameraKey,
  SceneCamera,
  SceneMoment,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** The camera with one moment's keyframe replaced; the other keyframe stays. */
export function withKey(
  camera: SceneCamera,
  at: SceneMoment,
  key: CameraKey
): SceneCamera {
  return at === "start"
    ? { start: key, end: camera.end }
    : { start: camera.start, end: key };
}
