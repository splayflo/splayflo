import type { FalDurationFormat } from "@splayflo/models";

export function formatFalDuration(
  seconds: number,
  format: FalDurationFormat | undefined
): number | string {
  if (format === "string") {
    return String(seconds);
  }
  if (format === "seconds") {
    return `${seconds}s`;
  }
  return seconds;
}
