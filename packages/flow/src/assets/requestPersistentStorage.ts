/** Asks the browser not to evict this origin's storage. Safe to call anywhere; resolves false when unsupported. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator?.storage?.persist) {
    return false;
  }
  return await navigator.storage.persist();
}
