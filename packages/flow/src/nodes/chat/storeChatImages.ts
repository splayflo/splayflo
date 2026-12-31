/**
 * Puts every copy into the media store. Called only once the submission was
 * built and not refused. `put` is not device-only, so each copy uploads and
 * every device can send it.
 */
export async function storeChatImages(
  copies: ReadonlyMap<string, Blob>,
  put: (blob: Blob) => Promise<string>
): Promise<void> {
  await Promise.all([...copies.values()].map((blob) => put(blob)));
}
