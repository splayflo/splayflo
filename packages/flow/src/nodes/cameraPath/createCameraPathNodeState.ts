import { DEFAULT_CAMERA_PATH } from "./constants";
import type { CameraPathNodeState } from "./types";

export function createCameraPathNodeState(): CameraPathNodeState {
  return {
    kind: "cameraPath",
    name: "",
    nameCleared: false,
    keyframes: DEFAULT_CAMERA_PATH.keyframes.map((keyframe) => ({
      ...keyframe,
    })),
    duration: DEFAULT_CAMERA_PATH.duration,
  };
}
