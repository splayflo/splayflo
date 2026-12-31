import type { AnimatedState, AnimationState } from "./types";

const ANIMATED_STATES: ReadonlySet<AnimationState> = new Set<AnimatedState>([
  "active",
  "error",
  "wired",
]);

export function isAnimatedState(s: AnimationState): s is AnimatedState {
  return ANIMATED_STATES.has(s);
}
