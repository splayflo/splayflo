import { BYTEDANCE_UPSCALER_CONTRACT } from "@splayflo/models";
import { GEMINI_OMNI_FLASH_12_UPSCALE_CONTRACT } from "@splayflo/models/contracts/models/fal/geminiOmniFlash12Variants";
import type { VideoJobPhase } from "@/nodes/llm/types";

/** The node kind; the upscaler's contract names it as its node. */
export const VIDEO_UPSCALE_KIND = "videoUpscale";
export const DEFAULT_UPSCALE_MODEL = BYTEDANCE_UPSCALER_CONTRACT.modelRef;
export const UPSCALE_MODELS = [
  DEFAULT_UPSCALE_MODEL,
  GEMINI_OMNI_FLASH_12_UPSCALE_CONTRACT.modelRef,
];
export const GEMINI_RESOLUTION_LABELS = {
  "720p": "720p",
  "1080p": "1080p",
  "4k": "4K",
};

/**
 * fal's default `target_resolution` (captured schema, 2026-10-12). The
 * contract cannot carry it: a value default is filled in at admission and
 * sent, which would send a resolution beside a Scale ratio.
 */
export const DEFAULT_TARGET_RESOLUTION = "1080p";

/** fal's 4K: 3840×2160 total pixels, the most a Scale ratio may produce. */
export const FOUR_K_PIXELS = 3840 * 2160;

export const PRO_TIER = "pro";
/** fal: 10-bit and 12-bit output require the Pro tier. */
export const PRO_ONLY_BIT_DEPTHS: readonly number[] = [10, 12];

/**
 * USD per second of output at 30 fps, from fal's model page
 * (fal.ai/models/fal-ai/bytedance-upscaler/upscale/video, read 2026-10-12).
 * fal publishes no other resolution's rate.
 */
export const UPSCALE_USD_PER_SECOND_AT_30_FPS: Readonly<
  Record<string, number>
> = {
  "1080p": 0.0072,
  "2k": 0.0144,
  "4k": 0.0288,
};
/** The frame rate the rates above are quoted at. */
export const PRICED_BASE_FPS = 30;
/** fal: "Processing at 60fps doubles the cost". */
export const PRICED_DOUBLE_FPS = 60;
export const UPSCALE_60_FPS_MULTIPLIER = 2;
/** fal: Pro "makes the price 10 times of the normal price". */
export const UPSCALE_PRO_MULTIPLIER = 10;

/** Resolutions whose result may pass the 100 MiB Muse keeps of a job's file. */
export const LARGE_OUTPUT_RESOLUTIONS: readonly string[] = ["6k", "8k"];

/** The job phases during which a render is under way. */
export const RUNNING_PHASES: readonly VideoJobPhase[] = [
  "queued",
  "running",
  "downloading",
  "validating",
  "storing",
];

// Labels in fal's own enum order (the captured schema's), keyed by fal's value.
export const RESOLUTION_LABELS = {
  "1080p": "1080p",
  "2k": "2K",
  "4k": "4K",
  "6k": "6K",
  "8k": "8K",
} satisfies Record<string, string>;
export const TIER_LABELS = {
  fast: "Fast",
  standard: "Standard",
  pro: "Pro",
} satisfies Record<string, string>;
export const PRESET_LABELS = {
  general: "General",
  ugc: "UGC",
  short_series: "Short series",
  aigc: "AIGC",
  old_film: "Old film",
} satisfies Record<string, string>;
export const FIDELITY_LABELS = {
  high: "High",
  medium: "Medium",
} satisfies Record<string, string>;
export const BIT_DEPTH_LABELS = {
  "8": "8-bit",
  "10": "10-bit",
  "12": "12-bit",
} satisfies Record<string, string>;

/** The name each setting goes by in messages. */
export const UPSCALE_SETTING_NAMES = {
  targetResolution: "Resolution",
  scaleRatio: "Scale",
  targetFps: "Frame rate",
  enhancementTier: "Tier",
  enhancementPreset: "Preset",
  fidelity: "Fidelity",
  bitDepth: "Color depth",
} satisfies Record<string, string>;

/** One line under each control: fal's own description, shortened. */
export const UPSCALE_HINTS = {
  node: "Upscales the wired video with the selected model.",
  size: "Resolution picks a named size; Scale multiplies the source, up to 4K.",
  frameRate: "The result's frame rate, 24 to 120 fps.",
  tier: "Fast and Standard cost the same; Pro restores with a large model and costs ten times as much.",
  preset:
    "Tuned for the footage: general, user video, short drama, AI-generated, old film.",
  fidelity:
    "High keeps the source's texture with mild enhancement; Medium enhances more.",
  bitDepth: "10-bit and 12-bit need the Pro tier.",
} satisfies Record<string, string>;

export const UPSCALE_MESSAGES = {
  wireSource: "Wire the video to upscale.",
  waitingForSource: "Waiting for the source video",
  oneVideoPerWire: "Use Reduce to pick one from a collection",
  notInCatalog: "This server does not offer the upscaler.",
  historyNotReady: "The node's versions are still loading.",
  sourceMissing: "The source video is not ready yet.",
  tooLargeToScale: "This video is too large to scale; use Resolution.",
  enterRatio: "Enter a scale ratio.",
  largeOutput: "The result may pass the 100 MiB Muse keeps of a job's file.",
} satisfies Record<string, string>;
