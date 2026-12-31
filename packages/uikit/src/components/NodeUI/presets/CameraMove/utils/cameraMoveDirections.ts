import type { CameraMoves, MoveKeyframe } from "../CameraMove.types";
import {
  DIRECTIONS_CONVENTIONS,
  DIRECTIONS_IN_PLACE,
  DIRECTIONS_OPENING_NOTE,
  DIRECTIONS_OPENING_SHAKE,
  DIRECTIONS_STATIC,
  DIRECTIONS_STEADY_SHAKE,
} from "../constants";
import { describeMoveSegment } from "./describeMoveSegment";
import { formatMoveNumber } from "./formatMoveNumber";
import { moveFromFrameZero } from "./moveFromFrameZero";
import { shakeWords } from "./shakeWords";

/**
 * The move as camera directions for any video model's prompt: the shot's
 * length, what the camera may do, the conventions of the axes it uses, and
 * one timed line per stretch between keyframes with its amounts, easing and
 * note. Every amount is measured from frame 0, which is the start image
 * whatever it holds, as the preview plays it; frame 0's note opens the shot.
 */
export function cameraMoveDirections(
  camera: CameraMoves,
  length: number
): string {
  const zero = camera.keyframes[0];
  if (zero === undefined) {
    return "";
  }
  const keyframes: MoveKeyframe[] = camera.keyframes.map((keyframe) => ({
    ...keyframe,
    ...moveFromFrameZero(keyframe, zero),
  }));
  const first = keyframes[0] ?? zero;
  const header = `A ${formatMoveNumber(length, 2)}-second shot.`;
  const uses = {
    turn: keyframes.some(
      (keyframe) => keyframe.pan !== 0 || keyframe.tilt !== 0
    ),
    roll: keyframes.some((keyframe) => keyframe.roll !== 0),
    zoom: keyframes.some((keyframe) => keyframe.zoom !== 1),
  };
  const shakes = keyframes.map((keyframe) => keyframe.shake);
  const steadyShake = shakes.every((shake) => shake === first.shake);
  const moving = uses.turn || uses.roll || uses.zoom;
  const noted = keyframes.some((keyframe) => keyframe.note.trim() !== "");
  const shakeLine =
    first.shake > 0
      ? (steadyShake ? DIRECTIONS_STEADY_SHAKE : DIRECTIONS_OPENING_SHAKE)
          .replace("{word}", shakeWords(first.shake).word)
          .replace("{peak}", shakeWords(first.shake).peak)
      : "";
  if (!(moving || noted) && steadyShake) {
    return [header, shakeLine === "" ? DIRECTIONS_STATIC : shakeLine].join(
      "\n\n"
    );
  }
  const conventions = [
    uses.turn ? DIRECTIONS_CONVENTIONS.turn : "",
    uses.roll ? DIRECTIONS_CONVENTIONS.roll : "",
    uses.zoom ? DIRECTIONS_CONVENTIONS.zoom : "",
    steadyShake ? "" : DIRECTIONS_CONVENTIONS.shake,
  ].filter((line) => line !== "");
  const seconds = (time: number) => formatMoveNumber(time * length, 2);
  const lines: string[] = [];
  let from: MoveKeyframe = first;
  for (const keyframe of keyframes.slice(1)) {
    lines.push(
      `- ${seconds(from.time)}–${seconds(keyframe.time)}s: ${describeMoveSegment(
        from,
        keyframe,
        { opening: from.time === 0, steadyShake }
      )}`
    );
    from = keyframe;
  }
  if (from.time < 1) {
    lines.push(
      `- ${seconds(from.time)}–${seconds(1)}s: ${from.time === 0 ? "Hold the opening frame." : "Hold the final frame."}`
    );
  }
  const openingNote = first.note.trim();
  return [
    moving ? `${header} ${DIRECTIONS_IN_PLACE}` : header,
    conventions.join(" "),
    openingNote === ""
      ? ""
      : DIRECTIONS_OPENING_NOTE.replace("{note}", openingNote),
    shakeLine,
    lines.join("\n"),
  ]
    .filter((block) => block !== "")
    .join("\n\n");
}
