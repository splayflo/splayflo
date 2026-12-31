import {
  DEFAULT_CAMERA_MOVE_LENGTH,
  DEFAULT_CAMERA_MOVES,
} from "@splayflo/uikit";
import { CAMERA_MOVE_KIND } from "./constants";
import type { CameraMoveNodeState } from "./types";

export function createCameraMoveNodeState(): CameraMoveNodeState {
  return {
    kind: CAMERA_MOVE_KIND,
    name: "",
    nameCleared: false,
    camera: structuredClone(DEFAULT_CAMERA_MOVES),
    length: DEFAULT_CAMERA_MOVE_LENGTH,
  };
}
