import { useStore } from "@nanostores/react";
import type { SyncHandle } from "@splayflo/flow";
import { CanvasNotice } from "@splayflo/uikit";
import { COPY_ONLY_TEXT, RETRY_LABEL, SAVED_COPY_TEXT } from "./constants";

/**
 * While a wait answered from this device's copy (`copyOnly`), says so over
 * the canvas (sync spec §12). Hidden under a world mismatch, whose notice
 * says more (§8, "Waiting, and offline"). The route places it in UIKit's
 * `CanvasNotices`.
 */
export function CopyOnlyNotice({
  sync,
  ...mode
}: { sync: Pick<SyncHandle, "$status"> } & (
  | { localOnly?: false; onRetry?: never }
  | { localOnly: true; onRetry: () => void }
)) {
  const { copyOnly, world } = useStore(sync.$status);
  if (mode.localOnly) {
    return (
      <CanvasNotice action={{ label: RETRY_LABEL, onClick: mode.onRetry }}>
        {SAVED_COPY_TEXT}
      </CanvasNotice>
    );
  }
  if (!copyOnly || world.kind === "mismatch") {
    return null;
  }
  return <CanvasNotice>{COPY_ONLY_TEXT}</CanvasNotice>;
}
