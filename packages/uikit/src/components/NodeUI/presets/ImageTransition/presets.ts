import type { ImageTransitionSettings } from "./ImageTransition.types";

/** Each preset patches its named controls. Independent patches can be combined. */
export const IMAGE_TRANSITION_PRESETS = [
  {
    id: "tunnel",
    name: "Deep tunnel",
    group: "Connection",
    description:
      "Concentrates a deep approach into a brief seam. Keeps rotation, folds and impact effects.",
    settings: { depth: 64, focus: 12, softness: 0.06, easing: "smooth" },
    disabledSettings: { depth: 1 },
  },
  {
    id: "orbit",
    name: "Orbit",
    group: "Motion",
    description:
      "Adds a 60° turn through the connection. Keeps zoom, folds and impact effects.",
    settings: { spin: 60 },
    disabledSettings: { spin: 0 },
  },
  {
    id: "crease",
    name: "Fold",
    group: "Motion",
    description:
      "Adds bend and shear to the approaching surface. Keeps zoom, rotation and impact effects.",
    settings: { distortion: 0.3, shear: 0.2, angle: 35 },
    disabledSettings: { distortion: 0, shear: 0 },
  },
  {
    id: "shutter",
    name: "Stutter",
    group: "Impact",
    description:
      "Holds and releases camera motion around the seam. Keeps every spatial effect.",
    settings: { stutter: 0.65 },
    disabledSettings: { stutter: 0 },
  },
  {
    id: "fracture",
    name: "Signal tear",
    group: "Impact",
    description:
      "Adds brief displaced image strips around the seam. Keeps camera motion and color split.",
    settings: { glitch: 0.45 },
    disabledSettings: { glitch: 0 },
  },
  {
    id: "chroma",
    name: "Chromatic",
    group: "Impact",
    description:
      "Separates color edges around the seam. Keeps camera motion, tears and stutter.",
    settings: { chromatic: 0.35 },
    disabledSettings: { chromatic: 0 },
  },
] satisfies {
  id: string;
  name: string;
  group: string;
  description: string;
  settings: Partial<ImageTransitionSettings>;
  disabledSettings: Partial<ImageTransitionSettings>;
}[];
