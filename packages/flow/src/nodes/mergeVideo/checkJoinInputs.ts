import { FRAME_RATE_TOLERANCE_FPS, NOTHING_TO_JOIN_ERROR } from "./constants";
import { formatFps } from "./formatFps";
import type { JoinInputsCheck, JoinInputTrack } from "./types";

const describeTrack = (track: JoinInputTrack): string =>
  `${track.width}×${track.height} at ${formatFps(track.fps)} fps`;

/**
 * Inputs join only when they share a size and a frame rate. Nothing is scaled
 * or resampled, so the first input that differs is named with input 1.
 */
export function checkJoinInputs(
  tracks: readonly JoinInputTrack[]
): JoinInputsCheck {
  const first = tracks[0];
  if (first === undefined) {
    return { ok: false, error: NOTHING_TO_JOIN_ERROR };
  }
  for (const [position, track] of tracks.entries()) {
    if (
      track.width !== first.width ||
      track.height !== first.height ||
      Math.abs(track.fps - first.fps) > FRAME_RATE_TOLERANCE_FPS
    ) {
      return {
        ok: false,
        error: `Input ${position + 1} is ${describeTrack(track)}; input 1 is ${describeTrack(first)}.`,
      };
    }
  }
  return { ok: true, width: first.width, height: first.height, fps: first.fps };
}
