import type { CameraKeyframe, LlmModality } from "@splayflo/models";
import type {
  AcceptedProvenance,
  MODEL3D_CREATION_REVISION,
  SubmissionManifest,
} from "@splayflo/wire";
import type { XYPosition } from "@xyflow/react";
import type { MediaRef } from "@/assets/types";
import type { ResolveSourceCollectionFn } from "@/collections/types";
import type { GenerationNodeTransport } from "@/nodes/llm/generation/types";
import type {
  FansOutSourceFn,
  ResolveDatatypeFn,
  ResolveSourcePayloadFn,
} from "@/nodes/llm/resolveLlmSocketValue/resolveLlmSocketValue";
import type { SettingIntent } from "./inputRouting/types";
import type { LabeledReferencesConfig } from "./labeledReferences/types";
import type { PersistedVideoBatch } from "./video/types";

export type { LlmModality } from "@splayflo/models";

/**
 * An image part carries the stored blob, not a data URL: a base64 copy of
 * several megabytes of images is built and serialised on the main thread, and
 * froze the canvas for ~400 ms on five 2 MB images.
 */
export type LlmMessagePart =
  | { type: "text"; text: string }
  | { type: "image"; image: Blob };

export type LlmStreamChannel = "text" | "reasoning";

/** Token counts a text stream reports in its `usage` frame; each may be absent. */
export type StreamUsage = {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
};

type LlmRequestOf<TPart> = {
  model: string;
  system: string;
  messages: readonly [{ role: "user"; content: readonly TPart[] }];
  temperature?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
};

export type LlmRequestBody = LlmRequestOf<LlmMessagePart>;
export type LlmStreamInput =
  | LlmRequestBody
  | {
      version: 2;
      manifest: SubmissionManifest;
      files: readonly Blob[];
      chatTarget?: {
        canvasId: string;
        messageId: string;
        turnId: string;
        observedTurn?: string;
      };
    };

/**
 * A message part in the JSON `fields` of a multipart text request: an image
 * part holds the index of its file among the request's `images` parts.
 */
export type LlmFieldsMessagePart =
  | { type: "text"; text: string }
  | { type: "image"; image: number };

export type LlmRequestFields = LlmRequestOf<LlmFieldsMessagePart>;

export type LlmTextSettings = {
  temperature?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  /** A string-list setting a contract declares, such as Claude's effort. */
  effort?: string;
};

export type LlmImageSettings = {
  aspectRatio?: string;
  background?: string;
  imageSize?: string;
  imageResolution?: string;
  quality?: string;
  outputFormat?: string;
  expandPrompt?: boolean;
  seed?: number;
};

/** A 3D model run has no Generate-node settings: the node sends its own as `operationSettings`. */
export type LlmModelSettings = Record<string, never>;

export type LlmVideoSettings = {
  duration?: number;
  resolution?: string;
  aspectRatio?: string;
  generateAudio?: boolean;
  promptExpansionMode?: string;
  /** RIFE/FILM: frames made between each pair (1–4), shown as ×2…×5. */
  framesBetween?: number;
  /** RIFE/FILM: also interpolate from the last frame back to the first. */
  loop?: boolean;
  seed?: number;
};

export type LlmAudioSettings = {
  duration?: number;
  promptInfluence?: number;
  loop?: boolean;
};

export type LlmModalitySettings = {
  audio?: LlmAudioSettings;
  sunoMusic?: {
    title?: string;
    instrumental?: boolean;
    lyrics?: string;
    duration?: number;
  };
  sunoSounds?: { loop?: boolean };
  text?: LlmTextSettings;
  /** Authored settings also accept an operation's literal resolution key. */
  image?: LlmImageSettings & { resolution?: string };
  video?: LlmVideoSettings;
};

export type LlmMediaConfig = {
  adapter: LlmMediaAdapter;
};

export type VideoJobPhase =
  | "idle"
  | "queued"
  | "running"
  | "downloading"
  | "validating"
  | "storing"
  | "cancelled"
  | "succeeded"
  | "failed"
  | "blocked"
  | "missing"
  | "submission_unknown"
  | "result_unknown";

export type VideoJobStatus =
  | "queued"
  | "running"
  | "ready"
  | "failed"
  | "cancelled"
  | "missing"
  | "submission_unknown"
  | "result_unknown";
export type VideoJobLocalStage = "downloading" | "validating" | "storing";

export type VideoJobStatusResponse = {
  accepted?: AcceptedProvenance;
  status: VideoJobStatus;
  queuePosition?: number;
  error?: string;
  /** Features a synchronous image host dropped; sent with a ready image job. */
  warnings?: readonly ImageWarning[];
  /** The host finished, and the server is still saving the file. */
  saving?: boolean;
};

/**
 * What a tab has heard about one job so far: how many doorbells named it, and
 * how many times its stream has opened. A wait resolves once either grows.
 */
export type JobChangeMark = { readonly job: number; readonly opens: number };

/** Whether the tab's job stream is up; a waiting run shows "Reconnecting…" while it is not. */
export type JobConnectionState = "ok" | "reconnecting";

export type JobWaitOptions = {
  signal: AbortSignal;
  /**
   * Runs pass true, notices false. An app's stream may ignore it: Muse's is
   * open while its page lives, whatever a mark or a wait says (sync spec §12).
   */
  open: boolean;
  onConnection?: (state: JobConnectionState) => void;
};

/** The kinds of job the media coordinator runs. Same values as wire's `JobModality`. */
export type MediaJobModality = "image" | "video" | "audio" | "model";

export type VideoSubmitTransportInput = {
  version?: 1;
  modality: "video";
  model: string;
  prompt: string;
  /** The stored source image; the transport sends the blob as it is. */
  image?: Blob;
  /** Runs the camera-controls operation over `image`. */
  cameraTrajectory?: readonly CameraKeyframe[];
  settings?: LlmVideoSettings;
  /** Frozen at Run: every resend asks the server for the same kind of answer. */
  mock: boolean;
};

export type ImageSubmitTransportInput = {
  version?: 1;
  modality: "image";
  model: string;
  prompt: string;
  /** The stored reference images, sent as they are. */
  images: Blob[];
  settings?: LlmImageSettings;
  /** Frozen at Run: every resend asks the server for the same kind of answer. */
  mock: boolean;
};

export type MediaSubmitTransportInput =
  | VideoSubmitTransportInput
  | ImageSubmitTransportInput
  | {
      version: 2;
      manifest: SubmissionManifest;
      files: readonly Blob[];
      model3dCreationRevision?: typeof MODEL3D_CREATION_REVISION;
    };

export type VideoSubmitFailure =
  | { ok: false; code: "prevented" | "store_inconsistent"; error: string }
  | {
      ok: false;
      code: "rejected";
      reason:
        | "contract_changed"
        | "invalid_request"
        | "payload_too_large"
        | "unsupported_media_type"
        | "unprocessable";
      error: string;
    }
  | {
      ok: false;
      code: "retryable";
      /**
       * `transport`: a deadline ran out, the network failed, or the connection
       * closed with no reply. `server`: any other 5xx.
       */
      reason: "capacity" | "catalog_unavailable" | "transport" | "server";
      error: string;
      retryAfterMs?: number;
    }
  | {
      /**
       * Any other 4xx without a typed code, such as a 413 from Bun or a proxy.
       * It proves nothing about an earlier attempt with the same id.
       */
      ok: false;
      code: "http_error";
      status: number;
      error: string;
    };

export type VideoSubmitResult =
  | { ok: true; jobId: string; accepted?: AcceptedProvenance }
  | VideoSubmitFailure;

export type VideoStatusOutcome =
  | { ok: true; status: VideoJobStatusResponse }
  | {
      ok: false;
      code: "missing" | "prevented" | "store_inconsistent";
      error: string;
    }
  | { ok: false; code: "retryable"; error: string; retryAfterMs?: number };

export type VideoResultOutcome =
  | { ok: true; blob: Blob; mock?: boolean }
  | {
      ok: false;
      code:
        | "job_missing"
        | "prevented"
        | "store_inconsistent"
        | "artifact_missing"
        | "artifact_blocked";
      error: string;
    }
  | {
      ok: false;
      code: "not_ready";
      status: Exclude<VideoJobStatus, "ready">;
      error: string;
      retryAfterMs?: number;
    }
  | { ok: false; code: "retryable"; error: string; retryAfterMs?: number };

export type VideoCancelOutcome =
  | { outcome: "cancelled" }
  | { outcome: "abandoned" }
  | { outcome: "already_terminal"; status: "ready" | "failed" | "cancelled" }
  | { outcome: "prevented" }
  | { outcome: "missing" }
  | { outcome: "unknown" }
  | { outcome: "store_inconsistent" }
  | { outcome: "retryable"; error: string; retryAfterMs?: number };

/** One media job resource on the server, for image and video jobs alike. */
export type MediaJobAdapter = {
  submit(
    jobId: string,
    input: MediaSubmitTransportInput,
    signal?: AbortSignal
  ): Promise<VideoSubmitResult>;
  status(jobId: string, signal?: AbortSignal): Promise<VideoStatusOutcome>;
  result(
    jobId: string,
    options?: { retry?: boolean; signal?: AbortSignal }
  ): Promise<VideoResultOutcome>;
  cancel(jobId: string, signal?: AbortSignal): Promise<VideoCancelOutcome>;
  /** What this tab has heard about the job so far. `open` as in `JobWaitOptions`: Muse's stream ignores it. */
  changeMark(jobId: string, options: { open: boolean }): JobChangeMark;
  /** Resolves on a ring for the job, or a fresh stream, after `mark`; rejects on `signal`. */
  waitForChange(
    jobId: string,
    mark: JobChangeMark,
    options: JobWaitOptions
  ): Promise<void>;
};

/** A feature the provider dropped rather than failed on. Not persisted. */
export type ImageWarning = { feature: string; details?: string };

/** The job routes the LLM node's image and video runs go through. */
export type LlmMediaAdapter = {
  jobs: MediaJobAdapter;
};

/** One resolved wire into the omnimodal input socket. */
export type LlmResolvedInput = {
  shape?: "scalar" | "collection";
  /** Identity of this picture within an explicitly ordered image selection. */
  orderedItemId?: string;
  /** Identity of the edge this value arrived on. Collection items share it. */
  edgeId: string;
  /** 1-based rank among live incoming edges on the fan-in handle. */
  inputIndex: number;
  sourceNodeId: string;
  /** The source's name, with its output's name for a source of several named outputs ("Compose · Original image"): what the model reads. */
  sourceLabel: string;
  /** That output's name alone, when `sourceLabel` carries one. */
  sourceOutput?: string;
  /** Registry datatype of the source out-handle: "text" | "markdown" | "json" | "image" (open set). */
  datatype: string;
  payload: unknown;
};

export type LlmStreamResult =
  | {
      ok: true;
      stream: ReadableStream<string>;
      mock?: boolean;
      chatTurnId?: string;
    }
  | { ok: false; error: string; reason?: "contract_changed" };

export type LlmStreamAdapter = (
  body: LlmStreamInput,
  signal: AbortSignal
) => Promise<LlmStreamResult>;

export type LlmNodeData = {
  kind: string;
  name: string;
  nameCleared: boolean;
  helpText: string;
  modelRef: string;
  /** Legacy key; read only until the node migrates to `modelRef`. */
  model?: string;
  systemPrompt: string;
  userPrompt: string;
  settings?: LlmModalitySettings;
  settingIntent?: SettingIntent;
  settingsOpen?: boolean;
  cardLayout?: "compact" | "wide";
  media?: MediaRef | null;
  /** Explicit audio track choices keyed by retained History version ID. */
  audioTakeChoices?: Record<string, string>;
  /** Persisted video batch ledger; replaces legacy jobId/jobIds. */
  videoBatch?: PersistedVideoBatch;
  jobId?: string | null;
  /** Live provider job ids; legacy canvases may still hold jobId. */
  jobIds?: string[];
  runId?: number;
  /** How many times one Run click executes this node. Absent in legacy canvases. */
  runCount?: number;
  /** Send every reference picture framed with its source's name; absent = off. */
  labeledReferences?: boolean;
  /** Per-pair motion instructions keyed by the stable endpoint pair. */
  sequencePairPrompts?: Record<string, string>;
  /** Default take and explicit per-pair version choices for the ordered clip output. */
  clipTake?: number | null;
  clipOverrides?: Record<string, string>;
};

export type LlmNodeHandles = {
  model: string;
  input: string;
  system: string;
  user: string;
  out: string;
};

export type LlmNodeConfig<
  TState extends Record<string, unknown>,
  TKind extends string = string,
> = {
  kind: TKind;
  title: string;
  pickerLabel?: string;
  pickerGroup?: string;
  /** A generate node never makes a model file: the 3D Model node is its own kind. */
  modality: Exclude<LlmModality, "model">;
  /** This app provides typed sequence inputs and output resolvers. */
  sequence?: boolean;
  handles: LlmNodeHandles;
  handleDatatypes?: Readonly<Record<string, string>>;
  streamAdapter: LlmStreamAdapter;
  /** A local player may supply a recorded-run control for a specific card. */
  renderRunFooter?: (
    nodeId: string,
    reportState: (state: "idle" | "ready" | "running") => void
  ) => import("react").ReactNode;
  resolveSourcePayload: ResolveSourcePayloadFn;
  resolveDatatype?: ResolveDatatypeFn;
  resolveSourceCollection?: ResolveSourceCollectionFn;
  /** Which wired outputs fan out into one input per item; see `FansOutSourceFn`. */
  fansOutSource?: FansOutSourceFn;
  notify: (message: string) => void;
  stateCreator: () => TState;
  defaultPosition?: XYPosition;
  media?: LlmMediaConfig;
  generation?: GenerationNodeTransport;
  /** Enables saved-content inspection without a writer lease. */
  onInspectSavedMedia?: (ref: MediaRef) => void;
  /**
   * The Context and User prompts are Yjs text in the canvas document, edited
   * through a bound editor with each prompt's own undo (Yjs editor model spec
   * §5). Muse sets it. Other applications can keep plain strings.
   */
  promptFragments?: boolean;
  /**
   * The Labeled switch on Inputs: the app's frame drawing and prompt
   * sentences. Without it the node offers no switch.
   */
  labeledReferences?: LabeledReferencesConfig;
};
