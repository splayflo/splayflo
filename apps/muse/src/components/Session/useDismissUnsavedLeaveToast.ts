import { useStore } from "@nanostores/react";
import { useFlowStorage } from "@splayflo/flow";
import { toast } from "@splayflo/uikit";
import * as React from "react";
import { UNSAVED_LEAVE_TOAST_ID } from "@/session/constants";

/**
 * Takes the "not saved yet" toast down once the open canvas saves: its
 * "Leave anyway" no longer has anything to warn about.
 */
export function useDismissUnsavedLeaveToast(canvasId: string): void {
  const storage = useFlowStorage();
  const status = useStore(storage.canvases.saveStatus(canvasId));
  React.useEffect(() => {
    if (status === "saved") {
      toast.dismiss(UNSAVED_LEAVE_TOAST_ID);
    }
  }, [status]);
}
