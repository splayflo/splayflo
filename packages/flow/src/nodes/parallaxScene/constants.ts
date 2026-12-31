import type { DepthConvention } from "@splayflo/uikit";

/** Bump when drawing changes what the same settings render, so every scene reads "out of date". */
export const SCENE_RENDER_VERSION = 2;

export const DEPTH_CONVENTIONS = [
  "marigold-spectral",
  "grayscale-near-white",
  "grayscale-near-black",
] satisfies readonly DepthConvention[];

/** The scene’s undo history uses the key `<node id>:scene`. */
export const PARALLAX_SCENE_OBJECT = "scene";

/** A render shows its progress at most this often: a frame takes milliseconds, and each shown update re-renders the node and its card. */
export const RENDER_PROGRESS_INTERVAL_MS = 100;
