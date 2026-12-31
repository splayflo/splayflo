import type { DepthConvention } from "./types";

export const DEPTH_CONVENTION_LABELS = {
  "marigold-spectral": "Marigold Spectral · red near / blue far",
  "grayscale-near-white": "Grayscale · white near / black far",
  "grayscale-near-black": "Grayscale · black near / white far",
} satisfies Record<DepthConvention, string>;

export const DEPTH_CONVENTION_OPTIONS = [
  { value: "marigold-spectral", label: "Marigold Spectral" },
  { value: "grayscale-near-white", label: "Grayscale · white near" },
  { value: "grayscale-near-black", label: "Grayscale · black near" },
] satisfies readonly { value: DepthConvention; label: string }[];

export { SPECTRAL_STOPS } from "@splayflo/depth-scene";
