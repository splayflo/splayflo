import { requestBodyTooLargeError } from "@/nodes/llm/requestBodyTooLargeError";
import type { RunGaugeReading } from "./readRunGauge";

/**
 * Why the gauge is red, in the words Run would use: the size first, then the
 * count; undefined while the run is under both limits.
 */
export function runGaugeReason(reading: RunGaugeReading): string | undefined {
  const reasons = [
    reading.overSize ? requestBodyTooLargeError(reading.maxBytes) : undefined,
    reading.overPictures
      ? `This model takes at most ${reading.maxPictures} pictures.`
      : undefined,
  ].filter((reason) => reason !== undefined);
  return reasons.length === 0 ? undefined : reasons.join(" ");
}
