import { toast } from "@splayflo/uikit";
import { showUnsavedLeaveToast } from "@/components/Session/showUnsavedLeaveToast";
import { SIGN_OUT_FAILED_TEXT } from "@/session/constants";
import type { LeaveOptions } from "@/session/types";
import type { MuseSignOut } from "@/signOut/types";
import { CANCEL_FAILED_TEXT, TAB_BUSY_TEXT } from "./constants";

/**
 * Sign out from the orb, or from a screen that has no orb, and say why it
 * stopped: "Another tab is still busy", "Sign-out didn't work. Try again.",
 * or the "Your last change is not saved yet" toast, whose "Leave anyway"
 * starts it again without the save stopping it. A cancel that failed says
 * the sign-out may finish later. Signing out, staying at step 3's stop, or a
 * start that did nothing (a sign-out already under way) raises nothing:
 * "Signing out…" shows the rest.
 */
export function startSignOut(
  signOut: Pick<MuseSignOut, "start">,
  options?: LeaveOptions
): void {
  signOut.start(options).then((outcome) => {
    if (outcome === null) {
      return;
    }
    if (outcome.end === "busy") {
      toast.error(TAB_BUSY_TEXT);
    } else if (outcome.end === "failed") {
      toast.error(SIGN_OUT_FAILED_TEXT, {
        action: {
          label: "Retry",
          // The canvas reopened after the failure. Leave anyway applied only
          // to that attempt. Check for unsaved edits again on Retry.
          onClick: () => startSignOut(signOut),
        },
      });
    } else if (outcome.end === "unsaved") {
      showUnsavedLeaveToast(() => startSignOut(signOut, { skipSave: true }));
    }
    if (outcome.cancelFailed) {
      toast.error(CANCEL_FAILED_TEXT);
    }
  });
}
