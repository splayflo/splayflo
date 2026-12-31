import type { InkFlowPose, InkFlowSettings } from "./InkFlow.types";

/** Flow-position 100% spans this many shader time units at unit speed. */
export const INK_FLOW_POSITION_SPAN = 30;
export const INK_FLOW_START_POSE = {
  swirl: 0.72,
  scale: 1,
  stretch: 0.48,
  filaments: 0.7,
  cells: 0.66,
  relief: 0.28,
  position: 0,
} satisfies InkFlowPose;
export const INK_FLOW_END_POSE = {
  ...INK_FLOW_START_POSE,
  position: (8 * 0.42) / INK_FLOW_POSITION_SPAN,
} satisfies InkFlowPose;

export const INK_FLOW_SETTINGS = {
  seed: 731,
  swirl: 0.72,
  scale: 1,
  stretch: 0.48,
  filaments: 0.7,
  cells: 0.66,
  relief: 0.28,
  flow: 0.42,
} satisfies InkFlowSettings;
