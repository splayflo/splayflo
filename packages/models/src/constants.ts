import type {
  CameraTrajectoryLimits,
  HostId,
  ImageModelCapabilityEntry,
  ImageSettingKey,
  LlmModality,
  ModelFilterState,
  ModelSortKey,
  VideoSettingKey,
} from "./types";

/** Curated model vendors, independent of the service hosting each model. */
export const MODEL_PROVIDER_IDS = {
  anthropic: "anthropic",
  openai: "openai",
  google: "google",
  alibaba: "alibaba",
  deepseek: "deepseek",
  spacexai: "spacexai",
  mistral: "mistral",
  moonshotai: "moonshotai",
  minimax: "minimax",
  zai: "zai",
} satisfies Readonly<Record<string, string>>;

export const CURATED_PROVIDERS: readonly string[] =
  Object.values(MODEL_PROVIDER_IDS);

/**
 * Image and video rows count as curated only when listed here, whatever their
 * vendor. Other modalities keep the vendor allowlist above.
 */
export const CURATED_MODEL_IDS: Readonly<
  Partial<Record<LlmModality, readonly string[]>>
> = {
  audio: [
    "kie:ai-music-api/generate",
    "kie:ai-music-api/sounds",
    "fal:elevenlabs/sound-effects/v3",
  ],
  image: [
    "fal:fal-ai/seedvr/upscale/image",
    "fal:google/nano-banana-3",
    "fal:google/nano-banana-3/upsample",
    "fal:openai/gpt-image-2.6/flare",
    "fal:fal-ai/flux/schnell",
    "fal:xai/grok-imagine-image/v2.0",
    "fal:alibaba/qwen-image-3",
    "kie:nano-banana-2-1",
    "kie:minimax-h3-image",
    // Not vercel:meta/muse-image-1.0: Vercel's gateway forwards Muse edits
    // to Meta as multipart, which Meta refuses (vercel/ai#21485).
    "fal:meta/muse-image",
    "openrouter:meta/muse-image",
    "openrouter:microsoft/mai-image-2.6-flash",
    "fal:microsoft/mai-image-2.7",
    "fal:microsoft/mai-image-2.7/flash",
  ],
  video: [
    "kie:grok-imagine-video-1-5-preview",
    "fal:fal-ai/pixverse/c1",
    "fal:minimax/h3-max",
    "fal:minimax/h3-max-turbo",
    "fal:google/gemini-omni-flash/v1.1",
    "fal:google/gemini-omni-flash/v1.2",
    "fal:google/gemini-omni-flash/v1.2/edit",
    "fal:google/gemini-omni-flash/v1.2/extend",
    "fal:google/gemini-omni-flash/v1.2/image-to-video",
    "fal:google/gemini-omni-flash/v1.2/text-to-video",
    "fal:alibaba/wan-3.0",
  ],
};

/** The model a new image node starts on. */
export const DEFAULT_IMAGE_MODEL_ID = "fal:microsoft/mai-image-2.7/flash";

/** The model a new Sound node starts on. */
export const DEFAULT_AUDIO_MODEL_ID = "fal:elevenlabs/sound-effects/v3";
/** The model a new video node starts on. */
export const DEFAULT_VIDEO_MODEL_ID = "fal:minimax/h3-max-turbo";

/** Rows that lead the list under every sort, in this order. */
export const PINNED_MODEL_IDS: readonly string[] = [DEFAULT_IMAGE_MODEL_ID];

export const MODEL_HOST_IDS = {
  vercel: "vercel",
  openrouter: "openrouter",
  fal: "fal",
  anthropic: "anthropic",
  kie: "kie",
} satisfies { readonly [Key in HostId]: Key };

export const HOST_IDS: readonly HostId[] = Object.values(MODEL_HOST_IDS);

export const HOST_LABELS: Readonly<Record<HostId, string>> = {
  vercel: "Vercel",
  openrouter: "OpenRouter",
  fal: "fal",
  anthropic: "Anthropic",
  kie: "Kie.ai",
};

export const MODEL_SORT_KEYS: readonly ModelSortKey[] = [
  "newest",
  "name-a-z",
  "name-z-a",
];

export const MODEL_SORT_LABELS: Readonly<Record<ModelSortKey, string>> = {
  newest: "Newest",
  "name-a-z": "Name: A to Z",
  "name-z-a": "Name: Z to A",
};

export const DEFAULT_MODEL_SORT: ModelSortKey = "newest";

export const DEFAULT_MODEL_FILTERS: ModelFilterState = {
  search: "",
  recommendedOnly: true,
  imageInput: false,
  reasoning: false,
  hiddenHosts: [],
};

/** Bumped whenever `ModelSummary`'s shape changes. A mismatch discards a whole catalog payload. */
export const MODEL_CATALOG_VERSION = 19;

/** The video operation that turns an input image into a clip from a prompt. */
export const IMAGE_TO_VIDEO_OPERATION = "image-to-video";

/**
 * The video operation that moves the camera over a start image along a
 * keyframed path. fal names the endpoint after it.
 */
export const CAMERA_CONTROLS_OPERATION = "camera-controls";

/**
 * fal's `camera_trajectory` bounds, read from H3 Max's camera-controls schema
 * (captured 2026-09-17,
 * mirrored in fixtures/falEndpointSchemas.json and checked there by
 * falModels.test.ts). fal publishes no ceiling on distance.
 */
export const CAMERA_TRAJECTORY_LIMITS = {
  minKeyframes: 2,
  maxKeyframes: 12,
  minTime: 0,
  maxTime: 1,
  minElevation: -90,
  maxElevation: 90,
  exclusiveMinDistance: 0,
  maxAzimuthTurns: 32,
} satisfies CameraTrajectoryLimits;

/**
 * Every image-path model gets this. `aspectRatio` is documented for imagen, BFL
 * and xAI, and measured as honoured; anything a model does not support degrades
 * to a provider warning, never a failure.
 */
export const DEFAULT_IMAGE_SETTING_KEYS: readonly ImageSettingKey[] = [
  "aspectRatio",
];

/** The two `imageConfig` options measured as effective on the gateway chat path. */
export const GOOGLE_CHAT_IMAGE_SETTING_KEYS: readonly ImageSettingKey[] = [
  "aspectRatio",
  "outputFormat",
];

/** The fixed enum published by `@ai-sdk/google`'s `imageConfig.aspectRatio`. */
export const GOOGLE_CHAT_ASPECT_RATIOS: readonly string[] = [
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
];

/**
 * `imageOutputOptions.mimeType` accepts only these two. `webp` has no
 * representation there and would fail before generation.
 */
export const GOOGLE_CHAT_OUTPUT_FORMATS: readonly string[] = ["png", "jpeg"];

/**
 * Video controls with a verified request mapping. `resolution` and
 * `generateAudio` stay out until their mappings are probe-verified: gateway
 * takes `${number}x${number}` where we speak `480p`, and no audio option is
 * named anywhere.
 */
export const VIDEO_UI_SETTING_KEYS: readonly VideoSettingKey[] = [
  "aspectRatio",
  "duration",
];

/**
 * Models measured as **rejecting** image input. A denylist, not an allowlist.
 *
 * The catalog publishes no image-input fact for any `type: "image"` model - all
 * of them report `modalities.input: ["text"]`, the editing models included - so
 * whichever way the default goes, it is a bet rather than a reading. This table
 * used to hold the models allowed to take an image, and that shape rotted the
 * only way it could: the gateway re-prefixed `xai/*` to `spacexai/*` and dropped
 * imagen, three of the four ids stopped matching anything, and image input went
 * silently dead for 29 of 30 models with nothing in the code able to notice.
 *
 * Inverted, a stale key costs one failed request carrying the provider's own
 * error instead of a feature that disappears unannounced. Rows still record
 * `verifiedAt` and `evidence` - a probe run id or a doc URL - and a refusal is
 * only ever recorded from a measurement, never from a description that implies
 * a limitation.
 */
export const IMAGE_MODEL_CAPABILITIES: Readonly<
  Record<string, ImageModelCapabilityEntry>
> = {
  "google/imagen-4.0-fast-generate-001": {
    acceptsImageInput: false,
    imageInputSource: "probe",
    supportsMask: false,
    settings: ["aspectRatio"],
    settingsSource: "default",
    verifiedAt: "2026-08-15",
    evidence:
      'probe 2026-08-15 (PR4): HTTP 400, "Image editing failed with the following error: No uri or raw bytes are provided in media content."',
  },
};
