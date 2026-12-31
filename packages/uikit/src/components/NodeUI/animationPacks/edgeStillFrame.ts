import { sampleKeyframes } from "./sampleKeyframes";
import type { AnimatedState, EdgeChannel } from "./types";

export type EdgeStillFrame = { offsetDistance: string; opacity: number };

/** Halfway through a loop: the glow mid-wire at the brightness it holds there. */
const LOOP_MIDDLE = 0.5;

/**
 * The frame an edge loop rests on under reduce motion (spec principle 7): the
 * loop's middle, which still reads as work in progress. `motion` skipping a
 * loop jumps to its last keyframe, which for these packs is off the wire or
 * fully faded. A state that plays once has no still frame (`null`): it ends
 * where it ends, at once.
 */
export function edgeStillFrame(
  edge: EdgeChannel,
  state: AnimatedState | "pending"
): EdgeStillFrame | null {
  if (state === "pending") {
    const { from, to } = edge.pendingOpacity;
    return { offsetDistance: "50%", opacity: (from + to) / 2 };
  }
  const transition = edge.transition[state];
  if ((transition.repeat ?? 0) <= 0) {
    return null;
  }
  const times = transition.times;
  const offsets = edge.offsetKeyframes[state].map((value) =>
    Number.parseFloat(value)
  );
  const offset = sampleKeyframes(offsets, times, LOOP_MIDDLE);
  return {
    offsetDistance: `${offset}%`,
    opacity: sampleKeyframes(edge.opacityKeyframes[state], times, LOOP_MIDDLE),
  };
}
