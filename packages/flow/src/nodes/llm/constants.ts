import type { HostId } from "@splayflo/models";
import type { GenerativeNodeKind } from "./isGenerativeNodeKind";
import type { MediaJobModality } from "./types";
import type { VideoObservingIssue } from "./video/types";
/** Lowest run count the node accepts. Running zero times is not a thing. */
export const LLM_RUN_COUNT_MIN = 1;

export const MOCK_MODE_CHANGED =
  "Mock LLM changed. Review the request and try again.";

/**
 * Highest run count the node accepts. Each iteration appends a history version
 * (retention cap 50) and spends real API or media-job cost, and eight
 * variations is already more than one sitting can triage.
 */
export const LLM_RUN_COUNT_MAX = 8;

/**
 * How many iterations of one batch may be in flight, per modality. Media is
 * narrower: each iteration also decodes, hashes, and stores an asset, and the
 * providers reject bursts (see `isCapacityRejection`).
 */
export const LLM_RUN_CONCURRENCY: Record<
  "text" | "image" | "video" | "audio" | "model",
  number
> = {
  text: 4,
  image: 2,
  video: 2,
  model: 2,
  audio: 2,
};

/** Each media job kind as a sentence names it: "1 of 1 3D model runs failed". */
export const MEDIA_JOB_WORDS = {
  image: "image",
  video: "video",
  model: "3D model",
  audio: "audio",
} satisfies Record<MediaJobModality, string>;

/** The same word, capitalized, for a job's own notices: "3D model job failed". */
export const MEDIA_JOB_TITLES = {
  image: "Image",
  video: "Video",
  model: "3D model",
  audio: "audio",
} satisfies Record<MediaJobModality, string>;

/**
 * Always appended to a text node's system prompt. A node's output is data
 * flowing into another node, a file, or the vault.
 */
export const NO_PREAMBLE_INSTRUCTION =
  "Output only the answer. No preamble, no restating the request, no announcing what you are about to do, no closing offer of further help.";

/**
 * Hosts as they were spelled in the old `host/model` reference form, which
 * canvases saved before the switch to `host:model` still hold.
 */
export const LEGACY_SLASH_REF_HOSTS: ReadonlyMap<string, HostId> = new Map([
  ["gateway", "vercel"],
  ["openrouter", "openrouter"],
  ["fal", "fal"],
]);

/** The commit met a context whose draft was lost to repair or predates it. */
export const VIDEO_RUN_DETAILS_MISSING_ERROR =
  "Video run details are missing, so the video was not added to history";

/** A new run would replace a video batch that is still running or paused. */
export const VIDEO_BATCH_OPEN_ERROR =
  "A video batch is still open. Stop it, or reload the page to resume it.";

/** The footer of a node whose open batch another device drives (sync spec §10). */
export const MEDIA_RUN_BLOCKING_ISSUES: ReadonlySet<string> =
  new Set<VideoObservingIssue>([
    "artifact_missing",
    "store_inconsistent",
    "submission_unknown",
    "result_unknown",
  ]);

export const RUNNING_ELSEWHERE_LABEL = "Running on another device";

/** A new run would replace an image batch that is still running or paused. */
export const IMAGE_BATCH_OPEN_ERROR =
  "An image batch is still open. Stop it, or reload the page to resume it.";

/** A new run would replace a 3D model run that is still running or paused. */
export const MODEL_BATCH_OPEN_ERROR =
  "A 3D model run is still open. Stop it, or reload the page to resume it.";

/** A new run would go ahead past a 3D model job the ledger cannot account for. */
export const MODEL_JOB_NEEDS_ATTENTION_ERROR =
  "A 3D model job needs attention. Dismiss its notice first.";

/** What a new run is told while a batch of its kind is still open. */
export const OPEN_BATCH_ERROR = {
  image: IMAGE_BATCH_OPEN_ERROR,
  video: VIDEO_BATCH_OPEN_ERROR,
  model: MODEL_BATCH_OPEN_ERROR,
  audio:
    "An audio batch is still open. Stop it, or reload the page to resume it.",
} satisfies Record<MediaJobModality, string>;

/** A new run would go ahead past a video job the ledger cannot account for. */
export const VIDEO_JOB_NEEDS_ATTENTION_ERROR =
  "A video job needs attention. Dismiss its notice first.";

/**
 * Automatic resends of one run's submit after a transport or server failure,
 * in a row, before the run pauses until a reload. A server that stays
 * down must not loop forever. A resend reuses the job id, so it is never a
 * second paid call (I1).
 */
export const MAX_SUBMIT_RESENDS = 10;

/**
 * How long an image run waits out capacity refusals, resending after each
 * `Retry-After`, before it pauses until a reload. Video pauses at the first
 * refusal.
 */
export const IMAGE_CAPACITY_WAIT_MS = 5 * 60 * 1000;

/**
 * A run already submitted whose job the server no longer has: its row
 * outlived `TERMINAL_ROW_TTL_MS` and was collected.
 */
export const IMAGE_RESULT_EXPIRED_ERROR =
  "This result expired; results are kept for 7 days";

/** A run asked for in a tab that does not hold the canvas lock. */
export const READ_ONLY_CANVAS_ERROR =
  "This canvas is open in another tab; run it there.";

/**
 * Room left in a submit for its multipart framing (boundaries, part headers),
 * which the size check cannot measure before the browser builds the body.
 */
export const MULTIPART_FRAMING_BYTES = 64 * 1024;

/** The shortest video offered when a duration domain publishes no minimum. */
export const DEFAULT_MIN_VIDEO_DURATION_SECONDS = 3;

/** The longest video offered when a duration domain publishes no maximum. */
export const DEFAULT_MAX_VIDEO_DURATION_SECONDS = 15;

/** The node kind each modality's LLM node registers as. No kind holds audio. */
export const GENERATIVE_KIND_BY_MODALITY = {
  text: "llmText",
  image: "llmImage",
  video: "llmVideo",
  audio: "llmAudio",
} satisfies Record<"text" | "image" | "video" | "audio", GenerativeNodeKind>;

/** fal's camera-controls rewrite drops camera words beside a Camera Path (Camera Move spec, "With a Camera Path"). */
export const CAMERA_WORDS_IGNORED_NOTICE =
  "Camera controls follow the Camera Path only. fal drops camera words, so the Camera Move's directions have no effect here.";

/**
 * The edge data key holding a picture wire's keyframe time, `{ version: 1,
 * time }`, a share of the clip from 0 (the first frame) to 1 (the last).
 */
export const LLM_KEYFRAME_TIME_KEY = "llmKeyframeTime";
