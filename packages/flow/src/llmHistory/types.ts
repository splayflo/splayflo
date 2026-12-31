import type {
  GenerationHistoryRecord,
  GenerationHistoryVersion,
  SegmentCutoutMedia,
} from "@splayflo/sync";
import type {
  AcceptedProvenance,
  GenerationSequenceTag,
  SubmissionManifest,
} from "@splayflo/wire";
import type { MediaRef } from "@/assets/types";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import type {
  LlmAudioSettings,
  LlmImageSettings,
  LlmModelSettings,
  LlmTextSettings,
  LlmVideoSettings,
} from "@/nodes/llm/types";

export type GenerationModality = "text" | "image" | "video" | "audio" | "model";

type GenerationDraftBase = {
  sequence?: GenerationSequenceTag;
  accepted?: AcceptedProvenance;
  /** Exact input manifest and stored assets for a task-specific image edit. */
  request?: PersistedOperationSubmit;
  /** Original assets retained even when the submitted files are annotated derivatives. */
  inputMedia?: readonly MediaRef[];
  /** The model reference exactly as the run sent it. Usually `host:modelId`;
   *  a bare id from a wired model socket or legacy data is kept as is. */
  modelRef: string;
  /** Catalog display name at run time, else the model id. */
  modelName: string;
  /** `runVariantFor(...).operation`, e.g. `image-to-image`, `text-to-text`. */
  operation: string;
  /** fal endpoint id; absent on hosts with one id per model. */
  endpoint?: string;
  /**
   * The settings exactly as the run sent them. Set by a node whose settings
   * have no Generate-node type (Upscale Video); its `settings` is then `{}`.
   */
  operationSettings?: SubmissionManifest["settings"];
  /** The stored inputs the run sent, by asset id, in submission order. */
  inputAssetIds?: readonly string[];
};

/** What the run resolver knows before the server answers. */
export type GenerationDraft =
  | (GenerationDraftBase & { modality: "audio"; settings: LlmAudioSettings })
  | (GenerationDraftBase & { modality: "text"; settings: LlmTextSettings })
  | (GenerationDraftBase & { modality: "image"; settings: LlmImageSettings })
  | (GenerationDraftBase & { modality: "video"; settings: LlmVideoSettings })
  | (GenerationDraftBase & { modality: "model"; settings: LlmModelSettings });

/** The stored record. The intersection distributes over the union. */
export type GenerationMeta = GenerationDraft & {
  /** The server answered from the mock adapter. */
  mock: boolean;
  segmentCutout?: SegmentCutoutMedia;
};

export type FlowLlmHistoryVersion = GenerationHistoryVersion<
  MediaRef,
  GenerationMeta
>;

export type FlowLlmHistoryRecord = GenerationHistoryRecord<
  MediaRef,
  GenerationMeta
>;
