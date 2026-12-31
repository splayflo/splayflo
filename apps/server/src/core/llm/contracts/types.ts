import type {
  KieImageBinding,
  KieSunoAudioBinding,
  OperationContract,
  OutputContract,
  Scalar,
} from "@splayflo/models";
import type { AcceptedProvenance, SubmissionManifest } from "@splayflo/wire";
import type { ImageProviderInput } from "@/core/llm/imageJobs/types";
import type { TextRequest } from "@/core/llm/types";
import type { VideoProviderInput } from "@/core/llm/video/types";
export type CheckedImage = {
  dataUrl: string;
  sha256: string;
  mime: string;
  bytes: number;
  width: number;
  height: number;
  alpha?: boolean;
  convertedFrom?: CheckedImage;
};
/** An uploaded MP4, checked by its box headers; never decoded. */
export type CheckedVideo = {
  data: Uint8Array<ArrayBuffer>;
  sha256: string;
  mime: "video/mp4";
  durationMs?: number;
  width?: number;
  height?: number;
  bytes: number;
};
/** The fal storage URL fills a scalar field or appends to an ordered array. */
export type FalUpload = { field: string; video: CheckedVideo; append?: true };
export type EncodedKieImageOperation = {
  kind: "kie-image-json";
  endpointId: KieImageBinding["endpointId"];
  input: Record<string, string | number | boolean>;
} & (
  | { referenceField?: never; references?: never }
  | {
      referenceField: "image_input" | "image_urls";
      references: readonly CheckedImage[];
    }
);
export type EncodedKieVideoOperation = {
  kind: "kie-video-json";
  endpointId: "grok-imagine-video-1-5-preview";
  input: Record<string, Scalar>;
  images: readonly {
    field: "image_urls" | "first_frame_url" | "last_frame_url";
    image: CheckedImage;
  }[];
};
export type EncodedKieSunoAudioOperation = {
  kind: "kie-suno-audio-json";
  endpointId: KieSunoAudioBinding["endpointId"];
  input: Record<string, Scalar>;
};
export type EncodedOperation =
  | EncodedKieSunoAudioOperation
  | EncodedKieImageOperation
  | EncodedKieVideoOperation
  | {
      kind: "fal-json";
      endpointId: string;
      body: Record<string, unknown>;
      uploads?: readonly FalUpload[];
    }
  | { kind: "openrouter-image-json"; body: Record<string, unknown> }
  | { kind: "sdk-text"; request: TextRequest }
  | { kind: "sdk-image"; request: ImageProviderInput }
  | { kind: "sdk-video"; request: VideoProviderInput };
export type AcceptedSubmission = {
  contract: OperationContract;
  manifest: SubmissionManifest;
  files: ReadonlyMap<number, CheckedImage>;
  videos: ReadonlyMap<number, CheckedVideo>;
  encoded: EncodedOperation;
  provenance: AcceptedProvenance;
};
export type ContractProviderInput = {
  kind: "contract";
  accepted: Omit<AcceptedSubmission, "contract"> & {
    /** Only the admitted facts provider ports need, including after restart. */
    contract: Pick<
      OperationContract,
      | "contractId"
      | "modelRef"
      | "operationId"
      | "output"
      | "routePolicy"
      | "strategy"
    >;
  };
};
export type DispatchContract = {
  version: 1;
  endpointId: string;
  output: OutputContract;
};
