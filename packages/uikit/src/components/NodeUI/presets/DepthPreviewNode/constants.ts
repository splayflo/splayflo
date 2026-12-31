import type {
  DepthImageSize,
  DepthLoopMotion,
  DepthPreviewSpeed,
} from "./DepthPreviewNode.types";

/** One trip around the loop, by speed: the preview and the export share it. */
export const DEPTH_LOOP_SECONDS = {
  mellow: 8,
  normal: 5,
  fast: 3,
} satisfies Record<DepthPreviewSpeed, number>;

export const DEPTH_LOOP_MOTION_OPTIONS = [
  { value: "sway", label: "Sway" },
  { value: "orbit", label: "Orbit" },
  { value: "eight", label: "Figure 8" },
] satisfies readonly { value: DepthLoopMotion; label: string }[];

/** An MP4 keeps the original's pixels up to 1920 on the long side. */
export const DEPTH_EXPORT_MP4_LONG_SIDE_PX = 1920;
export const DEPTH_EXPORT_MP4_FPS = 30;
/** A GIF matches Parallax Scene's: 480 px on the long side, 20 fps. */
export const DEPTH_EXPORT_GIF_LONG_SIDE_PX = 480;
export const DEPTH_EXPORT_GIF_FPS = 20;
/** Frames spread over the loop that the GIF's one palette is chosen from. */
export const DEPTH_EXPORT_GIF_PALETTE_FRAMES = 4;

export const DEPTH_PREVIEW_SPEED_OPTIONS = [
  { value: "mellow", label: "Mellow" },
  { value: "normal", label: "Normal" },
  { value: "fast", label: "Fast" },
] satisfies readonly { value: DepthPreviewSpeed; label: string }[];

/** Width of the hugging card; keep in step with its `w-[26rem]` class. */
export const DEPTH_PREVIEW_WIDTH_PX = 416;
export const DEPTH_STAGE_MAX_PX = DEPTH_PREVIEW_WIDTH_PX;

/** Square preview with Muse's two-line header and controls, before measurement. */
export const DEPTH_PREVIEW_MAX_CARD_HEIGHT_PX = 814;

/**
 * Bounds of a resized card. The minimum keeps every control row plus a stage
 * of about 240px at rest; the maximum lets a portrait stage grow well past the cap.
 * Keep the classes complete literals so Tailwind can generate them.
 */
export const DEPTH_PREVIEW_RESIZE_MIN_WIDTH_PX = 320;
export const DEPTH_PREVIEW_RESIZE_MIN_HEIGHT_PX = 640;
export const DEPTH_PREVIEW_RESIZE_MAX_WIDTH_PX = 960;
export const DEPTH_PREVIEW_RESIZE_MAX_HEIGHT_PX = 1280;
export const DEPTH_PREVIEW_RESIZE_MIN_WIDTH_CLASS = "min-w-80";
export const DEPTH_PREVIEW_RESIZE_MIN_HEIGHT_CLASS = "min-h-160";
export const DEPTH_PREVIEW_RESIZE_MAX_WIDTH_CLASS = "max-w-240";
export const DEPTH_PREVIEW_RESIZE_MAX_HEIGHT_CLASS = "max-h-320";

/** Status box shape while no connected image has told us its own. */
export const DEPTH_STATUS_DEFAULT_SIZE = {
  width: 16,
  height: 9,
} satisfies DepthImageSize;
