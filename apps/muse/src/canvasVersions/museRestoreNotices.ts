import { toast } from "@splayflo/uikit";
import { RESTORED_ELSEWHERE_TEXT } from "./constants";
import { createRestoreNotices } from "./createRestoreNotices";

/**
 * This page's restored-elsewhere hold: the canvas route reports each
 * `onRestored` to it, and this tab's restores (the Versions panel) report
 * their start and end, so the tab that restored shows its own toast instead.
 */
export const museRestoreNotices = createRestoreNotices(() => {
  toast.info(RESTORED_ELSEWHERE_TEXT);
});
