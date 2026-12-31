import { useStore } from "@nanostores/react";
import { useFlowStorage } from "@splayflo/flow";
import { CanvasStatusDot } from "@splayflo/uikit";

/**
 * The open canvas's save status, from storage: saving, saved, or failed
 * until a save succeeds (D8).
 *
 * It subscribes so the flow route does not. The status changes on every
 * autosave; reading it in the route re-rendered the route, and with it
 * `FlowEditor`, `FlowEditorBody`, and every child that is not memoized,
 * including the canvas controls. The subscription belongs to the one
 * component that displays the value.
 */
export function CanvasSaveStatusDot({ canvasId }: { canvasId: string }) {
  const { canvases } = useFlowStorage();
  // One atom per canvas id, so the store keeps its identity across renders.
  const saveStatus = useStore(canvases.saveStatus(canvasId));

  return <CanvasStatusDot saveStatus={saveStatus} />;
}
