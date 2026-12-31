import type { AudioSpeedSettings } from "./types";

/** Identify the controls that the asynchronously prepared render input uses. */
export function audioSpeedMixKey({
  bands,
  range,
  reverseLimitMs,
}: AudioSpeedSettings): string {
  return JSON.stringify([
    range.start,
    reverseLimitMs,
    bands.map(({ id, detector, direction, strength }) => [
      id,
      detector,
      direction,
      strength,
    ]),
  ]);
}
