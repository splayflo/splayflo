import { isRecord } from "@/types/typeguards";
import type { SunoRunAudio } from "./types";

export const MAX_SUNO_AUDIO_BYTES = 128 * 1024 * 1024;
export const SUNO_AUDIO_RETRIEVAL_MS = 14 * 24 * 60 * 60 * 1000;

export function isRetiredSunoResult(run: {
  diagnostic: string | null;
  outputDecoder: unknown;
}): boolean {
  return run.outputDecoder === null && run.diagnostic === "suno_result_expired";
}

export function isSunoGenerationOutput(output: unknown): boolean {
  return (
    isRecord(output) &&
    output.datatype === "audio" &&
    isRecord(output.decoder) &&
    output.decoder.id === "kie-suno-tracks" &&
    output.decoder.version === 1
  );
}

export function sunoAudioCanRetrieve(
  audio: SunoRunAudio,
  now: number
): boolean {
  return (
    now < audio.deadlineAt &&
    (audio.downloadedBytes < MAX_SUNO_AUDIO_BYTES ||
      Object.keys(audio.staged ?? {}).length > 0 ||
      Object.keys(audio.rawStaged ?? {}).length > 0) &&
    (audio.takeSet?.slots.some(
      ({ status }) => status === "pending" || status === "unavailable"
    ) ??
      !(
        audio.diagnostic === "suno_manifest_limit" ||
        audio.diagnostic === "suno_manifest_invalid" ||
        audio.diagnostic === "suno_untrusted_origin" ||
        audio.diagnostic === "suno_result_decoder_unavailable"
      ))
  );
}

export function sunoAudioNeedsAttention(audio: SunoRunAudio | null): boolean {
  return (
    audio !== null &&
    (audio.targetGone === true ||
      audio.attachmentPending === true ||
      audio.attachmentBlocked !== undefined ||
      audio.diagnostic === "suno_take_identity_conflict" ||
      audio.takeSet?.slots.some(({ status }) => status !== "ready") === true)
  );
}
