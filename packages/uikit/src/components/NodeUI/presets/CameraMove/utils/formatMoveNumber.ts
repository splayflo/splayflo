/** `value` with at most `digits` decimals, no grouping, and never "-0". */
export function formatMoveNumber(value: number, digits: number): string {
  const text = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    useGrouping: false,
  }).format(value);
  return text === "-0" ? "0" : text;
}
