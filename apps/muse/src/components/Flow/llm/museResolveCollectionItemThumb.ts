import type { CollectionItem } from "@splayflo/flow";
import { loadCaptureAsset, loadThumbnail, toMediaRef } from "@splayflo/flow";
import { firstLineHeading } from "./firstLineHeading";

type LoadAsset = (assetId: string) => Promise<Blob | undefined>;
type LoadThumbnail = typeof loadThumbnail;
type ObjectUrls = Pick<typeof URL, "createObjectURL" | "revokeObjectURL">;

export type ResolvedCollectionThumb = {
  thumbSrc?: string;
  heading?: string;
  release?: () => void;
};

/** Resolves cached strip previews, falling back to the full image asset. */
export function createMuseResolveCollectionItemThumb(
  loadAsset: LoadAsset,
  getThumbnail: LoadThumbnail = loadThumbnail,
  objectUrls: ObjectUrls = URL
) {
  return async (
    item: CollectionItem,
    signal?: AbortSignal
  ): Promise<ResolvedCollectionThumb> => {
    const ref = toMediaRef(item.payload);
    if (!ref) {
      if (typeof item.payload !== "string") {
        return {};
      }
      const heading = firstLineHeading(item.payload);
      return heading === undefined ? {} : { heading };
    }
    if (ref.kind === "audio" || ref.kind === "model") {
      return {};
    }
    const blob =
      item.capturePosition !== undefined
        ? await loadCaptureAsset(loadAsset, ref.assetId, signal)
        : await loadAsset(ref.assetId);
    if (!blob) {
      return {};
    }
    const preview = await getThumbnail(ref.assetId, blob, ref.kind);
    if (!preview) {
      if (ref.kind === "video") {
        return {};
      }
      const src = objectUrls.createObjectURL(blob);
      return { thumbSrc: src, release: () => objectUrls.revokeObjectURL(src) };
    }
    const src = objectUrls.createObjectURL(preview);
    return { thumbSrc: src, release: () => objectUrls.revokeObjectURL(src) };
  };
}
