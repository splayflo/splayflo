import type { DepthPreviewSettings } from "./types";

export const DEFAULT_DEPTH_PREVIEW_SETTINGS = {
  convention: "marigold-spectral",
  strength: 50,
  speed: "normal",
  playing: true,
  motion: "orbit",
} satisfies DepthPreviewSettings;

export const DEPTH_PREVIEW_UNDOABLE_KEYS = [
  "convention",
  "strength",
  "speed",
  "playing",
  "motion",
] satisfies readonly (keyof DepthPreviewSettings)[];
