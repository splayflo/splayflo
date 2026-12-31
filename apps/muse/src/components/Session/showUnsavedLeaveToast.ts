import { toast } from "@splayflo/uikit";
import {
  LEAVE_ANYWAY_LABEL,
  UNSAVED_LEAVE_TEXT,
  UNSAVED_LEAVE_TOAST_ID,
} from "@/session/constants";

/**
 * A leave path stopped because a canvas save failed or ran long (D8). One
 * toast, raised
 * where the path started (the account menu, the sign-in screen, the
 * person-changed screen) and kept until closed; "Leave anyway" runs the path
 * again without the save wait.
 */
export function showUnsavedLeaveToast(leaveAnyway: () => void): void {
  toast.error(UNSAVED_LEAVE_TEXT, {
    id: UNSAVED_LEAVE_TOAST_ID,
    duration: Number.POSITIVE_INFINITY,
    action: { label: LEAVE_ANYWAY_LABEL, onClick: () => leaveAnyway() },
  });
}
