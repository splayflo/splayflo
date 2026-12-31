import type {
  MotionBinding,
  MotionCurve,
  StudyParameter,
} from "./timelineTypes";

// Times here are fractions of the initial clip. Once edited, a key is stored in seconds.
type Beat = [position: number, value: number, outgoing?: MotionCurve];
type Lane = { beats: Beat[]; binding?: MotionBinding };
export const STUDY_SCORES = {
  lowDrive: {
    beats: [[0, 1]],
    binding: {
      source: "pitch",
      listenHz: 110,
      follow: true,
      amount: 1,
      response: "quick",
      enabled: true,
    },
  },
  highDrive: {
    beats: [[0, 1]],
    binding: {
      source: "pitch",
      listenHz: 330,
      follow: true,
      amount: 1,
      response: "quick",
      enabled: true,
    },
  },
  pitchA: { beats: [[0, 110]] },
  pitchB: { beats: [[0, 330]] },
  plateTuning: { beats: [[0, 0.34]] },
  sandFriction: { beats: [[0, 0.54]] },
  passage: {
    beats: [
      [0, 0.04],
      [0.24, 0.16],
      [0.54, 0.54],
      [0.76, 0.71],
      [1, 0.98],
    ],
  },
  winding: {
    beats: [
      [0, 0.16],
      [0.24, 0.29],
      [0.55, 0.87, "hold"],
      [0.7, 0.87],
      [1, 0.58],
    ],
  },
  pinch: {
    beats: [
      [0, 0.19],
      [0.42, 0.53],
      [0.62, 0.68],
      [0.81, 0.27],
      [1, 0.15],
    ],
    binding: { source: "low", amount: 0.16, response: "slow", enabled: true },
  },
  ribbon: {
    beats: [[0, 0.57]],
    binding: { source: "high", amount: 0.44, response: "quick", enabled: true },
  },
  modeShift: {
    beats: [
      [0, 0],
      [0.22, 0.085],
      [0.47, 0.38],
      [0.73, 0.86],
      [1, 1],
    ],
  },
  agitation: {
    beats: [
      [0, 0.06],
      [0.25, 0.13],
      [0.44, 0.68],
      [0.53, 0.43],
      [0.75, 0.17],
      [1, 0.025],
    ],
    binding: { source: "low", amount: 0.36, response: "quick", enabled: true },
  },
  grainLight: {
    beats: [
      [0, 0.22],
      [0.47, 0.42],
      [1, 0.26],
    ],
    binding: { source: "high", amount: 0.62, response: "quick", enabled: true },
  },
  focusSweep: {
    beats: [
      [0, 0.2],
      [0.31, 0.32],
      [0.63, 0.68],
      [1, 0.76],
    ],
  },
} satisfies Record<StudyParameter, Lane>;
