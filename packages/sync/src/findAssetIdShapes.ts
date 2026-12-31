/** The shape of a SHA-256 asset id (flow's `sha256Blob`): 64 lowercase hex digits. */
const ASSET_ID_SHAPE = /[0-9a-f]{64}/g;

/**
 * Every asset-id-shaped run in text that could not be parsed. Each counts as
 * a reference, so an unreadable canvas keeps too much media rather than too
 * little (storage seam spec, "Finding references").
 */
export function findAssetIdShapes(text: string): Set<string> {
  return new Set(text.match(ASSET_ID_SHAPE) ?? []);
}
