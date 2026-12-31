import type { DepthLightMoment } from "@/components/NodeUI/presets/DepthLight/DepthLight.types";

export const DEPTH_LIGHT_WIDTH_PX = 416;

/**
 * Height of the hugging card with a 3:2 picture at the stage cap, Scene and
 * Video closed, measured in Storybook (2026-11-02: 1436px). Only a layout
 * hint until React Flow measures the node.
 */
export const DEPTH_LIGHT_MAX_CARD_HEIGHT_PX = 1440;

/**
 * Bounds of a resized card, as Depth Preview's. Keep the classes complete
 * literals so Tailwind can generate them.
 */
export const DEPTH_LIGHT_RESIZE_MIN_WIDTH_PX = 320;
export const DEPTH_LIGHT_RESIZE_MIN_HEIGHT_PX = 640;
export const DEPTH_LIGHT_RESIZE_MAX_WIDTH_PX = 960;
export const DEPTH_LIGHT_RESIZE_MAX_HEIGHT_PX = 1600;
export const DEPTH_LIGHT_RESIZE_MIN_WIDTH_CLASS = "min-w-80";
export const DEPTH_LIGHT_RESIZE_MIN_HEIGHT_CLASS = "min-h-160";
export const DEPTH_LIGHT_RESIZE_MAX_WIDTH_CLASS = "max-w-240";
export const DEPTH_LIGHT_RESIZE_MAX_HEIGHT_CLASS = "max-h-400";

export const DEPTH_LIGHT_DESCRIPTION =
  "Lights a picture from its depth map, with a Start and an End of light, then renders a video and its first and last frames.";

export const DEPTH_LIGHT_TEXT = {
  noPair: "Wire a picture and its depth map",
  preparing: "Preparing the light…",
  unreadable:
    "The stored light settings could not be read. Showing the starting light; your next change replaces them.",
};

export const DEPTH_LIGHT_VIEW_ITEMS = [
  { value: "original", label: "Original" },
  { value: "depth", label: "Depth" },
  { value: "lit", label: "Lit" },
] satisfies { value: "original" | "depth" | "lit"; label: string }[];

export const DEPTH_LIGHT_MOMENTS = [
  "start",
  "end",
] satisfies DepthLightMoment[];

export const DEPTH_LIGHT_COLOR_LABELS = {
  candle: "Candle",
  tungsten: "Tungsten",
  warm: "Warm",
  softWhite: "Soft white",
  white: "White",
  moonlight: "Moonlight",
  custom: "Custom color",
};
