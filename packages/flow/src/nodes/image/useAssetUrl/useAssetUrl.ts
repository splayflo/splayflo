import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { loadCaptureAsset } from "@/nodes/captureFrame/loadCaptureAsset";
import { useFlowStorage } from "@/storage/FlowStorageContext";

export function useAssetUrl(
  assetId: string | undefined,
  retryMissing = false
): {
  src: string | undefined;
  blob: Blob | null;
  blobPending: boolean;
  hasBlob: boolean;
  retry: () => void;
} {
  const { get: getMedia } = useFlowStorage().media;
  // The key leaves the storage out: an app has one, and useStoreImageFile and
  // useMediaImport seed this key with the blob they just stored.
  const query = useQuery({
    queryKey: ["asset", assetId],
    queryFn: async ({ signal }) => {
      if (!assetId) {
        return null;
      }
      const blob = retryMissing
        ? await loadCaptureAsset(getMedia, assetId, signal)
        : await getMedia(assetId);
      return blob ?? null;
    },
    enabled: Boolean(assetId),
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnMount: retryMissing
      ? (entry) => (entry.state.data === null ? "always" : false)
      : undefined,
  });

  const blob = query.data ?? null;
  const [url, setUrl] = React.useState<{ blob: Blob; src: string }>();

  React.useEffect(() => {
    if (!blob) {
      setUrl(undefined);
      return;
    }
    const src = URL.createObjectURL(blob);
    setUrl({ blob, src });
    return () => URL.revokeObjectURL(src);
  }, [blob]);

  return {
    blob,
    src: url?.blob === blob ? url.src : undefined,
    blobPending:
      Boolean(assetId) &&
      (query.isPending || (retryMissing && query.isFetching)),
    hasBlob: blob !== null,
    retry: () => {
      query.refetch().catch(() => undefined);
    },
  };
}
