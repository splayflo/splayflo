import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { NotAnImageError } from "@/assets/NotAnImageError";
import { normalizeImage } from "@/assets/normalizeImage";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";

export function useStoreImageFile(nodeId: string): {
  storing: boolean;
  storeError: string | null;
  handleFiles: (files: File[]) => void;
} {
  const queryClient = useQueryClient();
  const updateData = useUpdateNodeData(nodeId, mergeNodeDataPatch);
  const { put: putMedia } = useFlowStorage().media;
  const [storing, setStoring] = React.useState(false);
  const [storeError, setStoreError] = React.useState<string | null>(null);

  const handleFiles = React.useCallback(
    (files: File[]) => {
      const file = files[0];
      if (!file) {
        return;
      }
      setStoring(true);
      setStoreError(null);
      // biome-ignore lint/complexity/noVoid: fire-and-forget store pipeline
      void (async () => {
        try {
          const normalized = await normalizeImage(file);
          const assetId = await putMedia(normalized.blob);
          queryClient.setQueryData(["asset", assetId], normalized.blob);
          updateData({
            media: {
              kind: "image",
              assetId,
              mime: normalized.blob.type,
              width: normalized.width,
              height: normalized.height,
              size: normalized.blob.size,
              name: file.name || "pasted-image",
            },
          });
        } catch (error) {
          if (error instanceof NotAnImageError) {
            setStoreError("Not an image");
          } else if (
            error instanceof DOMException &&
            error.name === "QuotaExceededError"
          ) {
            setStoreError("Storage is full — free up space and retry");
          } else {
            setStoreError("Could not store image");
          }
        } finally {
          setStoring(false);
        }
      })();
    },
    [putMedia, queryClient, updateData]
  );

  return { storing, storeError, handleFiles };
}
