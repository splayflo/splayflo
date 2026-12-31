import type { CameraKeyframe, OutputContract } from "@splayflo/models";
import type { SegmentationGuidance } from "@splayflo/wire";
import type { ContractProviderInput } from "@/core/llm/contracts/types";
import type { HostCost } from "@/core/llm/types";
import type { LlmVideoSettings } from "@/domains/muse/store/videoSettings";
import type { SunoAudioTakes } from "./sunoAudioTakes";

export type VideoProviderInput = {
  kind?: "legacy";
  model: string;
  prompt: string;
  /** A data URL. The service resolves the client's asset ref before dispatch. */
  image?: string;
  /** Present only after the capability preflight passed camera controls. */
  cameraTrajectory?: readonly CameraKeyframe[];
  settings?: LlmVideoSettings;
};

/**
 * `certainty` is the whole point. `rejected` means the provider refused the
 * request and nothing was billed; `unknown` means a call may have happened.
 * Collapsing these into one failure is what makes a lost response buy a second
 * video, so the port never flattens an error to a string before deciding.
 */
export type ProviderDispatchFailure =
  | {
      ok: false;
      certainty: "rejected";
      status?: number;
      error: string;
      /** What the host reported about this call's bill, if anything. */
      cost?: HostCost;
    }
  | {
      ok: false;
      certainty: "unknown";
      status?: number;
      error: string;
      cost?: HostCost;
    };

export type ProviderVideoStatusResult =
  | {
      ok: true;
      status:
        | "pending"
        | "running"
        | "ready"
        | "failed"
        | "cancelled"
        | "expired";
      error?: string;
      /** The bill the host reported on this poll (OpenRouter's finished video). */
      cost?: HostCost;
    }
  | {
      ok: false;
      code: "missing" | "retryable";
      error: string;
      retryAfterMs?: number;
    };

export type ProviderVideoStreamResult =
  | {
      ok: true;
      stream: ReadableStream<Uint8Array>;
      mediaType: string;
      contentLength?: number;
      /** Ordered alternative for a definitively invalid staged candidate. */
      nextCandidate?: () => Promise<ProviderVideoStreamResult>;
    }
  | {
      ok: false;
      /**
       * `failed`: the host answered with a refusal every later read repeats
       * (fal's 422 model error); the job fails with `error`, unretried.
       */
      code: "missing" | "blocked" | "failed" | "retryable";
      error: string;
      retryAfterMs?: number;
    };

/** Bytes in one call. There is no id to poll and nothing to cancel remotely. */
export type GatewayVideoPort = {
  kind: "synchronous";
  generate(
    input: VideoProviderInput | ContractProviderInput,
    signal: AbortSignal
  ): Promise<
    | { ok: true; bytes: Uint8Array; mediaType: string; cost?: HostCost }
    | ProviderDispatchFailure
  >;
};

/** Extra native image masks retained beside a primary preview; no generation occurs on read. */
export type MaskCandidateSet =
  | {
      ok: true;
      items: readonly {
        index: number;
        bytes: Uint8Array;
        mediaType: string;
        score?: number;
        box?: readonly number[];
      }[];
    }
  | { ok: false; code: "missing" | "failed" | "retryable"; error: string };

/** A remote job. Providers may optionally expose upstream cancellation. */
export type RemoteVideoPort = {
  kind: "remote";
  /** Non-generative preparation runs while queued, before the paid dispatch fence. */
  prepareSubmit?: (
    input: ContractProviderInput,
    signal: AbortSignal
  ) => Promise<
    | {
        ok: true;
        send(signal: AbortSignal): ReturnType<RemoteVideoPort["submit"]>;
      }
    | { ok: false; error: string }
  >;
  submit(
    input: VideoProviderInput | ContractProviderInput,
    signal: AbortSignal
  ): Promise<
    | {
        ok: true;
        upstreamJobId: string;
        /** The host's own id for the call (fal's request id). */
        hostRequestId?: string;
      }
    | ProviderDispatchFailure
  >;
  status(
    upstreamJobId: string,
    signal: AbortSignal,
    model?: string
  ): Promise<ProviderVideoStatusResult>;
  result(
    upstreamJobId: string,
    signal: AbortSignal,
    output?: OutputContract,
    /** The settings the job was accepted with: a model decoder reads the file list they pick. */
    settings?: Readonly<Record<string, unknown>>,
    endpointId?: string,
    resultPolicy?: "segment-image"
  ): Promise<ProviderVideoStreamResult>;
  audioTakes?: SunoAudioTakes;
  candidates?(
    upstreamJobId: string,
    signal: AbortSignal,
    output: OutputContract,
    guidance?: SegmentationGuidance,
    resultPolicy?: "segment-image"
  ): Promise<MaskCandidateSet>;
  /** `accepted` is true only when the provider answered the cancel with 2xx. */
  cancel?(
    upstreamJobId: string,
    signal: AbortSignal,
    endpointId?: string
  ): Promise<{
    accepted: boolean;
    remote?: "confirmed" | "requested" | "negative" | "unknown";
  }>;
};

export type LlmVideoProvider = GatewayVideoPort | RemoteVideoPort;
