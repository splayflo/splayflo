import type { DepthFeel, SceneMix, Turn } from "./types";

/** Splits a turn between panning the room and shifting the layers; tanh gives soft edges. */
export function mixTurn(turn: Turn, feel: DepthFeel): SceneMix {
  const h = turn.h / feel.speedDeg;
  const v = turn.v / feel.speedDeg;
  return {
    pan: feel.panWeight * Math.tanh(h),
    panV: feel.panWeight * Math.tanh(v),
    px: feel.nearSign * Math.tanh(h / feel.depthTurn),
    py: feel.nearSign * Math.tanh(v / feel.depthTurn),
  };
}
