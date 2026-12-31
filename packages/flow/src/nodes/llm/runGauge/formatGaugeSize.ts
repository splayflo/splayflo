import { formatMegabytes } from "@splayflo/models/contracts/routing/formatMegabytes";

/**
 * `9.4 of 15 MB`: the run's size in tenths of MiB rounded up, then the
 * limit rounded down, so a size over the limit never reads equal to it.
 */
export function formatGaugeSize(bytes: number, maxBytes: number): string {
  const size = Math.ceil((bytes / (1024 * 1024)) * 10) / 10;
  return `${size} of ${formatMegabytes(maxBytes, "down")}`;
}
