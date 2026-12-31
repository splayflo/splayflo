type ObjectUrls = Pick<typeof URL, "createObjectURL" | "revokeObjectURL">;

export type MuseAssetUrl = {
  src: string;
  /** Lets go of this hold; the URL is revoked when the last one does. Safe to call twice. */
  release: () => void;
};

export type MuseAssetUrls = {
  acquire: (assetId: string, blob: Blob) => MuseAssetUrl;
};

/**
 * One object URL per stored asset, shared by every viewer showing it and
 * revoked when the last one lets go. A viewer resolves its payload again on
 * every edit to its source card; a fresh URL each time would reload a playing
 * video, so a second hold on the same asset gets the URL already out.
 */
export function createMuseAssetUrls(
  objectUrls: ObjectUrls = URL
): MuseAssetUrls {
  const held = new Map<string, { src: string; holds: number }>();
  return {
    acquire: (assetId, blob) => {
      const entry = held.get(assetId) ?? {
        src: objectUrls.createObjectURL(blob),
        holds: 0,
      };
      held.set(assetId, entry);
      entry.holds += 1;
      let released = false;
      return {
        src: entry.src,
        release: () => {
          if (released) {
            return;
          }
          released = true;
          entry.holds -= 1;
          if (entry.holds === 0) {
            held.delete(assetId);
            objectUrls.revokeObjectURL(entry.src);
          }
        },
      };
    },
  };
}
