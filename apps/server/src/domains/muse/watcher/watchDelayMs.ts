import type { JobModality } from "@splayflo/wire";
import type { ProviderId } from "@/core/llm/provider";
import { WATCH_IMAGE_MS, WATCH_KIE_MS, WATCH_MAX_MS } from "./constants";
import { watchBackoffMs } from "./watchBackoffMs";

/** The wait before the next host read of a job that is still running. */
export function watchDelayMs(
  modality: JobModality,
  reads: number,
  provider: ProviderId
): number {
  if (provider === "kie") {
    return WATCH_KIE_MS[Math.max(0, reads)] ?? WATCH_MAX_MS;
  }
  return modality === "image" ? WATCH_IMAGE_MS : watchBackoffMs(reads);
}
