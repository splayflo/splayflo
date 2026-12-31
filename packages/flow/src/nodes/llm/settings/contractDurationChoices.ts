import type { SettingDomain } from "@splayflo/models";
import {
  DEFAULT_MAX_VIDEO_DURATION_SECONDS,
  DEFAULT_MIN_VIDEO_DURATION_SECONDS,
} from "@/nodes/llm/constants";

/** Use the declared choices, or enumerate whole seconds within the domain. */
export function contractDurationChoices(
  domain: Pick<SettingDomain, "minimum" | "maximum" | "values">
): number[] {
  if (domain.values !== undefined) {
    return domain.values
      .filter((value): value is number => typeof value === "number")
      .sort((first, second) => first - second);
  }
  const first = Math.ceil(domain.minimum ?? DEFAULT_MIN_VIDEO_DURATION_SECONDS);
  const last = Math.floor(domain.maximum ?? DEFAULT_MAX_VIDEO_DURATION_SECONDS);
  return last < first
    ? []
    : Array.from({ length: last - first + 1 }, (_, index) => first + index);
}
