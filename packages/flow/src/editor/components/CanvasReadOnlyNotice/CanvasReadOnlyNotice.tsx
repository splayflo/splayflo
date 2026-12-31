import { useStore } from "@nanostores/react";
import { CanvasNotice } from "@splayflo/uikit";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { CANVAS_READ_ONLY_NOTICE, CANVAS_STALE_NOTICE } from "./constants";

/**
 * Says when this tab cannot edit the open canvas: another tab holds it, or
 * this tab is loading the copy that tab saved (D3). It follows this tab's
 * session on the canvas, so it says nothing while the editor owns the
 * canvas, is still opening, or is not mounted. Routes place it in UIKit's
 * `CanvasNotices`, under the mock banner.
 */
export function CanvasReadOnlyNotice({
  canvasId,
  readerMessage = CANVAS_READ_ONLY_NOTICE,
}: {
  canvasId: string;
  readerMessage?: string;
}) {
  const storage = useFlowStorage();
  const status = useStore(storage.canvases.sessionStatus(canvasId));
  if (status === "reader") {
    return <CanvasNotice>{readerMessage}</CanvasNotice>;
  }
  if (status === "stale") {
    return <CanvasNotice>{CANVAS_STALE_NOTICE}</CanvasNotice>;
  }
  return null;
}
