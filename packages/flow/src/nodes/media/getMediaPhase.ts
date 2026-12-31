import type { MediaNodePhase } from "@splayflo/uikit";

type MediaPhaseInputs = {
  storing: boolean;
  hasRef: boolean;
  blobPending: boolean;
  hasBlob: boolean;
};

export function getMediaPhase({
  storing,
  hasRef,
  blobPending,
  hasBlob,
}: MediaPhaseInputs): MediaNodePhase {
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
