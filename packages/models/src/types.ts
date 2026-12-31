/** A service that runs a model. `mock` is an adapter, not a host. */
export type HostId = "vercel" | "openrouter" | "fal" | "anthropic" | "kie";

/** A parsed `host/model` reference. `modelId` is the host's own id. */
export type ModelRef = { host: HostId; modelId: string };

export type LlmModality = "text" | "image" | "video" | "audio" | "model";

export type ModelSummary = {
  operationProjection?: import("./contracts/types").RoutingModel;
  /** One entry per approved operation: identity, recommendation and availability. */
  operationSummaries?: readonly import("./contracts/types").OperationSummary[];
  id: string;
  name: string;
  provider: string;
  /** The service that runs the model. `provider` stays the vendor (`owned_by`). */
  host: HostId;
  outputModality: LlmModality;
  inputModalities: readonly string[];
  contextLength: number;
  promptPrice: number;
  completionPrice: number;
  /** USD per generated image. Not a per-token rate. */
  imagePrice: number;
  createdAt: number;
  supportsReasoning: boolean;
  /** Always present. See `deriveModelCapabilities`. */
  capabilities: ModelCapabilities;
};

export type ModelFilterState = {
  search: string;
  /** Keep only recommended models. A recommendation never grants access. */
  recommendedOnly: boolean;
  /** Keep only models that take an input image (`capabilities.acceptsImageInput`). */
  imageInput: boolean;
  reasoning: boolean;
  /** Hosts the person switched off. Empty means every available host shows. */
  hiddenHosts: readonly string[];
};

export type ModelSortKey = "name-a-z" | "name-z-a" | "newest";

/** Which provider API a model is called through. Independent of `outputModality`. */
export type ModelPath = "audio" | "chat" | "image" | "video" | "model";

/**
 * How a capability fact was established. `docs` sits between `probe` and
 * `default`: vendor-documented but unmeasured. It may ship, but the picker
 * shows it as weaker than a probe.
 */
export type CapabilitySource = "catalog" | "probe" | "docs" | "default";

export type ImageSettingKey =
  | "aspectRatio"
  | "imageSize"
  | "quality"
  | "outputFormat"
  | "seed";

/** Keys match `LlmVideoSettings` field names exactly - `generateAudio`, never `audio`. */
export type VideoSettingKey =
  | "aspectRatio"
  | "resolution"
  | "duration"
  | "promptExpansionMode"
  | "generateAudio"
  | "seed";

export type VideoCapabilities = {
  operations: readonly string[];
  /** Published facts. Presence here does not mean the control ships - see `settings`. */
  resolutions: readonly string[];
  aspectRatios: readonly string[];
  /** Clip lengths of a text or image run. */
  durationsSeconds: readonly number[];
  /**
   * Clip lengths of a run along a camera path, present only on a model with
   * camera controls. The camera endpoint publishes its own range (H3 Max: 3 to
   * 15 s against 5 to 15 s). `durationsForRun` picks the list a run is held to.
   */
  cameraDurationsSeconds?: readonly number[];
  /** Documented prompt rewriting choices, only on reviewed MiniMax operations. */
  promptExpansionModes?: readonly string[];
  /**
   * Whether the output carries generated sound. Present only where the
   * provider publishes it; absent means not published, never "silent".
   * Whether it can be switched off is `settings` holding `generateAudio`.
   */
  generatesAudio?: boolean;
  /** Video controls we can correctly map to a request today. */
  settings: readonly VideoSettingKey[];
};

export type ModelCapabilities = {
  path: ModelPath;
  /** Whether the model accepts image input at all - never inferred as a count. */
  acceptsImageInput: boolean;
  /** Only when a provider publishes it or a probe measured it. */
  verifiedMaxInputImages?: number;
  supportsMask: boolean;
  /** Settings the node may render and the adapter may send. Everything else is hidden. */
  settings: readonly ImageSettingKey[];
  /** Enumerated when the provider publishes one; undefined = free-form W:H. */
  aspectRatios?: readonly string[];
  imageSizes?: readonly string[];
  /** Absent = the control is not offered at all. */
  outputFormats?: readonly string[];
  qualities?: readonly string[];
  video?: VideoCapabilities;
  /** Only when a provider publishes bounds. Absent = non-negative integer only. */
  seedRange?: { min: number; max: number };
  /**
   * How each half was established. They differ routinely: Google chat models
   * take image input on a catalog tag but got their settings from a probe, so
   * one `source` field would have to lie about one of them.
   */
  imageInputSource: CapabilitySource;
  settingsSource: CapabilitySource;
};

/** One curated row in `IMAGE_MODEL_CAPABILITIES`. Evidence is mandatory. */
export type ImageModelCapabilityEntry = {
  acceptsImageInput: boolean;
  imageInputSource: CapabilitySource;
  verifiedMaxInputImages?: number;
  supportsMask: boolean;
  settings: readonly ImageSettingKey[];
  settingsSource: CapabilitySource;
  aspectRatios?: readonly string[];
  imageSizes?: readonly string[];
  outputFormats?: readonly string[];
  qualities?: readonly string[];
  seedRange?: { min: number; max: number };
  /** ISO date the evidence was gathered. */
  verifiedAt: string;
  /** A probe run id from the harness, or a doc URL. A row with neither is not merged. */
  evidence: string;
};

/** A node setting the fal adapter can send. Keys match `LlmVideoSettings` and `ImageRequest`. */
export type FalSettingKey =
  | "aspectRatio"
  | "imageSize"
  | "outputFormat"
  | "seed"
  | "duration"
  | "resolution"
  | "promptExpansionMode"
  | "generateAudio";

/** How a node's duration in seconds is written: `8`, `"8"`, or `"8s"`. */
export type FalDurationFormat = "integer" | "string" | "seconds";

/** One fal endpoint. `fields` maps a node setting to this endpoint's input field. */
export type FalEndpoint = {
  id: string;
  fields: Partial<Record<FalSettingKey, string>>;
  /** Whether the input accepts `sync_mode`. Without it, media arrives as a URL. */
  syncMode: boolean;
  /** Whether the input accepts `num_images`. Recraft V4 and FLUX.2 Pro do not. */
  numImages: boolean;
};

export type FalImageEndpoint = FalEndpoint & {
  imageField: "image_url" | "image_urls" | "start_image_url";
};

/** An endpoint that moves the camera over a start image along a keyframed path. */
export type FalCameraEndpoint = FalImageEndpoint & {
  trajectoryField: "camera_trajectory";
};

/**
 * One curated picker row. `text` runs without an input image, `image` with
 * one, and `camera` with a camera path (which also needs the image).
 */
export type FalModelEntry = {
  /** Bare id; the catalog reference is `fal:${id}`. */
  id: string;
  name: string;
  vendor: string;
  outputModality: "image" | "video";
  /** Unix seconds, from fal `metadata.date` of the text endpoint. */
  createdAt: number;
  text: FalEndpoint;
  image?: FalImageEndpoint;
  camera?: FalCameraEndpoint;
  durationFormat?: FalDurationFormat;
  capabilities: ModelCapabilities;
  verifiedAt: string;
  evidence: string;
};

/**
 * One Claude model on the direct Claude API, as Anthropic's models overview
 * publishes it. Prices are USD per token at the base tier, the unit the
 * catalog uses for every text row.
 */
export type AnthropicModelEntry = {
  /** The Claude API id; the catalog reference is `anthropic:${id}`. */
  id: string;
  name: string;
  contextLength: number;
  promptPrice: number;
  completionPrice: number;
  verifiedAt: string;
  evidence: string;
};

/** What one run does: the operation, and on fal the endpoint it uses. */
export type RunVariant = {
  operation: string;
  endpoint?: string;
};

/**
 * One camera pose at a normalized point in the clip: fal's
 * `H3MaxCameraKeyframe`. The bounds are `CAMERA_TRAJECTORY_LIMITS`.
 */
export type CameraKeyframe = {
  /** Normalized clip time: 0 at the start, 1 at the end. */
  time: number;
  /** Horizontal angle around the subject, in degrees. Signed full turns are kept. */
  azimuth: number;
  /** Vertical angle around the subject, in degrees. */
  elevation: number;
  /** Distance from the subject, in normalized scene units. */
  distance: number;
};

/** A camera move: its keyframes, and the clip length their times divide. */
export type CameraPath = {
  keyframes: readonly CameraKeyframe[];
  /** Seconds. */
  duration: number;
};

export type CameraTrajectoryLimits = {
  minKeyframes: number;
  maxKeyframes: number;
  minTime: number;
  maxTime: number;
  minElevation: number;
  maxElevation: number;
  /** A distance must be strictly greater than this. */
  exclusiveMinDistance: number;
  /** Azimuth travel summed over consecutive keyframes, in full turns. */
  maxAzimuthTurns: number;
};
