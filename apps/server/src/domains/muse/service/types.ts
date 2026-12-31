import type { AcceptedProvenance, SubmissionManifest } from "@splayflo/wire";
import type { Person } from "@/core/auth/types";
import type { CheckedImage, CheckedVideo } from "@/core/llm/contracts/types";
import type { ProviderId } from "@/core/llm/provider";
import type { ImageWarning } from "@/core/llm/types";
import type { UsageApp } from "@/core/usage/types";
import type { VideoJobStatus } from "../store/types";
import type { MaskCandidatesOutcome } from "./maskCandidatesSchema";

/** One submit of either kind. The job id's prefix must name the same kind. */
export type ContractSubmitInput = {
  version: 2;
  modality: "image" | "video" | "audio" | "model";
  model: string;
  mock: boolean;
  manifest: SubmissionManifest;
  files: ReadonlyMap<number, CheckedImage>;
  videos?: ReadonlyMap<number, CheckedVideo>;
};
export type JobSubmitInput = ContractSubmitInput;

/** Who submits a job, and the app the request came from (`appFromOrigin`). */
export type JobCaller = { person: Person; app: UsageApp };

export type VideoSubmitFailure =
  | {
      ok: false;
      /** `missing`: the id names someone else's job, answered as if there were none. */
      code: "prevented" | "store_inconsistent" | "missing";
      error: string;
    }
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
      reason: "capacity" | "catalog_unavailable";
      error: string;
      retryAfterMs?: number;
    };

export type VideoSubmitServiceOutcome =
  | {
      ok: true;
      jobId: string;
      disposition: "created" | "existing";
      accepted?: AcceptedProvenance;
    }
  | VideoSubmitFailure;

export type VideoJobStatusResponse = {
  status: VideoJobStatus;
  accepted?: AcceptedProvenance;
  error?: string;
  /** A synchronous image handler's dropped features, once the job is ready. */
  warnings?: ImageWarning[];
  /** A queued host's ready job whose file the watcher is still saving. */
  saving?: true;
};

export type VideoStatusOutcome =
  | { ok: true; status: VideoJobStatusResponse }
  | {
      ok: false;
      code: "missing" | "prevented" | "store_inconsistent";
      error: string;
    }
  | { ok: false; code: "retryable"; error: string; retryAfterMs?: number };

export type VideoResultOutcome =
  | {
      ok: true;
      path: string;
      byteLength: number;
      mediaType: string;
      /** The provider stored on the job row; `mock` marks a fake result. */
      provider: ProviderId;
    }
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

/**
 * Every verb takes who is asking. The owner is checked (`checkAccess`)
 * before anything is answered or done: another person's job, and a row with
 * no owner asked about by a non-admin, get the answer an unknown id gets.
 */
export type VideoJobService = {
  observeKnownSubmit?(
    jobId: string,
    person: Person
  ): Promise<VideoSubmitServiceOutcome | undefined>;
  submit(
    jobId: string,
    input: JobSubmitInput,
    caller: JobCaller
  ): Promise<VideoSubmitServiceOutcome>;
  status(jobId: string, person: Person): Promise<VideoStatusOutcome>;
  result(
    jobId: string,
    options: { retry: boolean; person: Person }
  ): Promise<VideoResultOutcome>;
  /** Available for hosts that retain a collection beside their primary image. */
  maskCandidates?(
    jobId: string,
    person: Person
  ): Promise<MaskCandidatesOutcome>;
  cancel(jobId: string, person: Person): Promise<VideoCancelOutcome>;
  shutdown(): Promise<void>;
};
