import type { SettingDomain } from "@splayflo/models";
import {
  DEFAULT_MAX_VIDEO_DURATION_SECONDS,
  DEFAULT_MIN_VIDEO_DURATION_SECONDS,
} from "@/nodes/llm/constants";

export type DurationRange = { min: number; max: number };

/** Keep bounded whole-second domains when the caller uses a range control. */
export function contractDurationRange(
  domain: Pick<SettingDomain, "type" | "minimum" | "maximum" | "values">,
  wholeSeconds = false
): DurationRange | undefined {
  if (domain.values !== undefined) {
    return undefined;
  }
  if (domain.type === "integer" && wholeSeconds) {
    const { minimum, maximum } = domain;
    return typeof minimum === "number" &&
      Number.isSafeInteger(minimum) &&
      typeof maximum === "number" &&
      Number.isSafeInteger(maximum) &&
      minimum <= maximum
      ? { min: minimum, max: maximum }
      : undefined;
  }
  if (domain.type !== "number") {
    return undefined;
  }
  return {
    min: domain.minimum ?? DEFAULT_MIN_VIDEO_DURATION_SECONDS,
    max: domain.maximum ?? DEFAULT_MAX_VIDEO_DURATION_SECONDS,
  };
}
