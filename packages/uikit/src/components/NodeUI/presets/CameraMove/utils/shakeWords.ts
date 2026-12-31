import { SHAKE_WORDS } from "../constants";
import { formatMoveNumber } from "./formatMoveNumber";
import { shakeSway } from "./shakeSway";

/** How strong a shake of `gain` reads, and its largest sway in degrees as the directions write it. */
export function shakeWords(gain: number): { word: string; peak: string } {
  const sway = shakeSway(gain);
  const word =
    SHAKE_WORDS.find((step) => gain <= step.upTo)?.word ??
    SHAKE_WORDS.at(-1)?.word ??
    "";
  return {
    word,
    peak: formatMoveNumber(Math.max(sway.yaw, sway.pitch, sway.roll), 1),
  };
}
