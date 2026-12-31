import type { SceneMix } from "./types";

/** Moves a shown mix `ease` of the way to its target; it spreads one reading across display frames. */
export function easeMix(
  shown: SceneMix,
  target: SceneMix,
  ease: number
): SceneMix {
  return {
    pan: shown.pan + (target.pan - shown.pan) * ease,
    panV: shown.panV + (target.panV - shown.panV) * ease,
    px: shown.px + (target.px - shown.px) * ease,
    py: shown.py + (target.py - shown.py) * ease,
  };
}
