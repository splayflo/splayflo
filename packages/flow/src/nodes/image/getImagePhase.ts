import type { ImageNodePhase } from "@splayflo/uikit";

type ImagePhaseInputs = {
  storing: boolean;
  storeError: string | null;
  hasRef: boolean;
  blobPending: boolean;
  hasBlob: boolean;
};

export function getImagePhase({
  storing,
  storeError,
  hasRef,
  blobPending,
  hasBlob,
}: ImagePhaseInputs): ImageNodePhase {
  if (storeError) {
    return "error";
  }
  if (storing) {
    return "loading";
  }
  if (!hasRef) {
    return "empty";
  }
  if (blobPending) {
    return "loading";
  }
  return hasBlob ? "ready" : "error";
}
