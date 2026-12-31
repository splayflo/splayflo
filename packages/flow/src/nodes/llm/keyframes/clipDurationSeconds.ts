import type { RoutingOperation } from "@splayflo/models/contracts/types";

/**
 * The clip's length in seconds, as the Duration field shows it: the saved
 * value when it is a number, else the operation's own default when that is a
 * number, else unknown.
 */
export function clipDurationSeconds(
  operation: RoutingOperation | undefined,
  saved: Readonly<Record<string, unknown>>
): number | undefined {
  if (typeof saved.duration === "number") {
    return saved.duration;
  }
  const fallback = operation?.settings.duration?.default;
  return fallback?.kind === "value" && typeof fallback.value === "number"
    ? fallback.value
    : undefined;
}
