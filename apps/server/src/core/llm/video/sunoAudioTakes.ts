import type { OutputContract } from "@splayflo/models";
import type {
  ProviderVideoStatusResult,
  ProviderVideoStreamResult,
} from "./types";

export const MAX_SUNO_AUDIO_TAKES = 16;

/** The download source belongs only to a fresh observation. Persist identity and status, never this source. */
export type SunoAudioTake = {
  position: number;
  title: string;
} & (
  | { trackId: null; status: "missing-id" }
  | { trackId: string; status: "conflicting-id" }
  | {
      trackId: string;
      status: "unavailable";
      reason?: "missing-final-url" | "untrusted-final-url";
    }
  | { trackId: string; status: "available"; source: string }
);

export type SunoManifestIssue = {
  position: number;
  kind: "missing-id" | "conflicting-id" | "untrusted-final-url";
};

export type SunoAudioTakeList =
  | { ok: true; taskId: string; takes: readonly SunoAudioTake[] }
  | (Exclude<ProviderVideoStatusResult, { ok: true }> & {
      issues?: readonly SunoManifestIssue[];
    })
  | {
      ok: false;
      code: "failed";
      error: string;
      diagnostic?: "suno_manifest_limit" | "suno_untrusted_origin";
      issues?: readonly SunoManifestIssue[];
    };

export type SunoAudioDownload = ProviderVideoStreamResult & {
  diagnostic?:
    | "suno_take_too_large"
    | "suno_take_invalid"
    | "suno_untrusted_origin";
};

export type SunoAudioTakes = {
  list(
    taskId: string,
    signal: AbortSignal,
    output: OutputContract | undefined,
    endpointId: string | undefined
  ): Promise<SunoAudioTakeList>;
  download(
    take: Extract<SunoAudioTake, { status: "available" }>,
    signal: AbortSignal,
    endpointId: string | undefined,
    maxBytes?: number,
    chargeBytes?: (bytes: number) => boolean
  ): Promise<SunoAudioDownload>;
};
