import type { CollectionItem } from "@splayflo/flow";
import { loadCaptureAsset, toMediaRef } from "@splayflo/flow";
import { museMediaRefToViewerValue } from "./museMediaRefToViewerValue";

type LoadAsset = (assetId: string) => Promise<Blob | undefined>;
type ObjectUrls = Pick<typeof URL, "createObjectURL" | "revokeObjectURL">;

export type ResolvedCollectionPayload = {
  value: unknown;
  assetId?: string;
  release?: () => void;
};

export function createMuseResolveCollectionItemPayload(
  loadAsset: LoadAsset,
  objectUrls: ObjectUrls = URL,
  retryCapture = true
) {
  return async (
    item: Pick<CollectionItem, "payload" | "capturePosition">,
    signal?: AbortSignal
  ): Promise<ResolvedCollectionPayload> => {
    signal?.throwIfAborted();
    if (typeof item.payload === "string") {
      return { value: item.payload };
    }
    const ref = toMediaRef(item.payload);
    if (!ref || ref.kind === "model") {
      return { value: undefined };
    }
    const blob =
      retryCapture && item.capturePosition !== undefined
        ? await loadCaptureAsset(loadAsset, ref.assetId, signal)
        : await loadAsset(ref.assetId);
    signal?.throwIfAborted();
    if (!blob) {
      return { value: undefined };
    }
    const src = objectUrls.createObjectURL(blob);
    return {
      value: museMediaRefToViewerValue(ref, src),
      assetId: ref.kind === "image" ? ref.assetId : undefined,
      release: () => objectUrls.revokeObjectURL(src),
    };
  };
}
