import { isRecord } from "@/components/Compositor/utils/isRecord";
import type { CameraMoveData } from "../CameraMove.types";
import { CAMERA_MOVE_LENGTH_RANGE } from "../constants";
import { keyframesFromLegacy } from "../legacy/keyframesFromLegacy";
import { readLegacyCameraMoves } from "../legacy/readLegacyCameraMoves";
import { readMoveKeyframes } from "./readMoveKeyframes";
import { withFrameZero } from "./withFrameZero";

/**
 * A Camera Move node's data (`camera`, `length`), or `undefined` when any of
 * it is not something the node would write: the node then shows its invalid
 * panel and the output sends nothing. Version 1 data (named moves, before
 * keyframes) reads as the keyframes it showed. A move saved before frame 0
 * had a keyframe gains one at the start image, shaking as its first keyframe
 * did, so it plays as it did.
 */
export function readCameraMoves(data: unknown): CameraMoveData | undefined {
  if (!isRecord(data)) {
    return;
  }
  const { camera, length } = data;
  if (
    typeof length !== "number" ||
    !Number.isInteger(length) ||
    length < CAMERA_MOVE_LENGTH_RANGE.min ||
    length > CAMERA_MOVE_LENGTH_RANGE.max ||
    !isRecord(camera)
  ) {
    return;
  }
  if (camera.version === 1) {
    const legacy = readLegacyCameraMoves(camera);
    if (legacy === undefined) {
      return;
    }
    const keyframes = readMoveKeyframes(
      withFrameZero(keyframesFromLegacy(legacy, length))
    );
    return keyframes === undefined
      ? undefined
      : { camera: { version: 2, keyframes }, length };
  }
  if (camera.version !== 2 || !Array.isArray(camera.keyframes)) {
    return;
  }
  const keyframes = readMoveKeyframes(withFrameZero(camera.keyframes));
  return keyframes === undefined
    ? undefined
    : { camera: { version: 2, keyframes }, length };
}
