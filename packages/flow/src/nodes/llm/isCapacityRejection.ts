import type { VideoSubmitResult } from "./types";

/** Identifies a typed capacity refusal on video submit. */
export function isCapacityRejection(result: VideoSubmitResult): boolean {
  return (
    !result.ok &&
    result.code === "retryable" &&
    (result.reason === "capacity" ||
      result.error.toLowerCase().includes("too many running jobs"))
  );
}
