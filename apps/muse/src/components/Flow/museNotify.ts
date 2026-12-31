import { type CanvasSwitcherNotify, SAVE_FAILED_MESSAGE } from "@splayflo/flow";
import { toast } from "@splayflo/uikit";
import { UNSAVED_LEAVE_TOAST_ID } from "@/session/constants";

/**
 * The canvas editor's toasts. A failed save shares the leave paths' toast
 * id: a leave path whose save wait finds the failure replaces that toast
 * with its "Leave anyway" one, instead of raising a second. A question's
 * action and duration reach the toast as given. Work under way (`busy`, a
 * delete taking its page down) is an info toast under its id, which
 * `dismiss` takes down once the work ends.
 */
export const museNotify: CanvasSwitcherNotify = Object.assign(
  (message: string, options?: Parameters<CanvasSwitcherNotify>[1]): void => {
    if (message === SAVE_FAILED_MESSAGE) {
      toast.error(message, { id: UNSAVED_LEAVE_TOAST_ID });
      return;
    }
    if (options === undefined) {
      toast.error(message);
      return;
    }
    const { busy, ...shown } = options;
    if (busy === true) {
      toast.info(message, shown);
      return;
    }
    toast.error(message, shown);
  },
  {
    dismiss: (id: string) => {
      toast.dismiss(id);
    },
  }
);
