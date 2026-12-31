/** Whole or tenth mebibytes of `bytes`. A size above a limit rounds up and the limit rounds down, so the two never read equal. */
export function formatMegabytes(bytes: number, round: "up" | "down"): string {
  const tenths = (bytes / (1024 * 1024)) * 10;
  const rounded =
    (round === "up" ? Math.ceil(tenths) : Math.floor(tenths)) / 10;
  return `${rounded} MB`;
}
