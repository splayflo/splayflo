/** Identifies a selected image on its wire across reordering, saving and reload. */
export function orderedKeyframeKey(edgeId: string, versionId: string): string {
  return `${edgeId}:pick:${encodeURIComponent(versionId)}`;
}
