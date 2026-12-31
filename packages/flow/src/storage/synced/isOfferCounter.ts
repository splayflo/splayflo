/**
 * A well-formed `meta.offerDue` or `meta.offeredUpTo` (sync spec §6, §11): a
 * safe whole number from zero. Any other value is malformed, and readers
 * read it as due.
 */
export function isOfferCounter(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
