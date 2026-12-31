import type {
  ImageTransitionSettings,
  ImageTransitionShot,
} from "./ImageTransition.types";

export const IMAGE_TRANSITION_SHOT = {
  start: { x: 0.5, y: 0.5, zoom: 1 },
  end: { x: 0.5, y: 0.5, zoom: 1 },
  hold: 1.4,
  motion: 0,
  direction: 0,
  easing: "smooth",
} satisfies ImageTransitionShot;
export const IMAGE_TRANSITION_SETTINGS = {
  duration: 1.4,
  exit: { x: 0.5, y: 0.5 },
  entry: { x: 0.5, y: 0.5 },
  depth: 128,
  focus: 1,
  arrivalScale: 1,
  arrivalAngle: 0,
  handoff: 0.5,
  softness: 0.08,
  style: "dive",
  angle: 0,
  distortion: 0,
  spin: 0,
  easing: "smooth",
  connection: true,
  shear: 0,
  glitch: 0,
  chromatic: 0,
  stutter: 0,
  impactWidth: 0.18,
} satisfies ImageTransitionSettings;
export const IMAGE_TRANSITION_RENDER_VERSION = 12;
export const IMAGE_TRANSITION_STYLES = {
  dive: 0,
  push: 1,
  wipe: 2,
  flow: 3,
  dissolve: 4,
};
export const IMAGE_TRANSITION_PREVIEW_MAX = 1024;
export const IMAGE_TRANSITION_SHORT_SIDE = { "720p": 720, "1080p": 1080 };
