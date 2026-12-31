/** A whole number from 0: a count, a time or a sequence number in an answer. */
export function isWholeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
