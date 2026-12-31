export function getMediaStoreError(error: unknown): string {
  if (error instanceof DOMException && error.name === "QuotaExceededError") {
    return "Storage is full — free up space and retry";
  }
  return error instanceof Error ? error.message : "Could not store media";
}
