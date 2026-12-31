import { MEDIA_JOB_WORDS } from "./constants";
import type { MediaJobModality } from "./types";

/** What the node says when a job's result could not be stored here. */
export function saveFailureMessage(
  modality: MediaJobModality,
  cause: unknown
): string {
  const reason = cause instanceof Error ? cause.message : String(cause);
  return `Could not save the ${MEDIA_JOB_WORDS[modality]}: ${reason}`;
}
