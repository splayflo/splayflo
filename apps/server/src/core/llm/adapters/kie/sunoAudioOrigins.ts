import { isSunoAudioModelRef } from "@splayflo/models/contracts/models/kie/sunoAudio";
import type { KieSunoAudioBinding } from "@splayflo/models/contracts/types";

export type SunoAudioEndpoint = KieSunoAudioBinding["endpointId"];
export type SunoAudioOrigins = Readonly<
  Partial<Record<SunoAudioEndpoint, readonly string[]>>
>;

const VERIFIED_SUNO_FINAL_ORIGIN = "https://tempfile.aiquickdraw.com";

/** Independent Music and Sounds grants backed by the 2026-12-02 terminal result evidence. */
export const SUNO_AUDIO_RESULT_ORIGINS: SunoAudioOrigins = Object.freeze({
  "ai-music-api/generate": [VERIFIED_SUNO_FINAL_ORIGIN],
  "ai-music-api/sounds": [VERIFIED_SUNO_FINAL_ORIGIN],
});

export function isSunoAudioEndpoint(
  value: unknown
): value is SunoAudioEndpoint {
  return value === "ai-music-api/generate" || value === "ai-music-api/sounds";
}

export function sunoAudioCanRun(modelRef: string, mock: boolean): boolean {
  if (!isSunoAudioModelRef(modelRef) || mock) {
    return true;
  }
  const endpoint = modelRef.slice("kie:".length);
  return (
    isSunoAudioEndpoint(endpoint) &&
    !!SUNO_AUDIO_RESULT_ORIGINS[endpoint]?.length
  );
}
