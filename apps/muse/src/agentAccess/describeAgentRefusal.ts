export function describeAgentRefusal(code: string): string {
  switch (code) {
    case "offline":
      return "Connect to the internet and try again.";
    case "sign_in":
      return "Sign in to this Muse account and try again.";
    case "unsaved":
      return "Your last change is still saving. Try again when it has saved.";
    case "waiting":
    case "sync_unavailable":
      return "Muse could not confirm the canvas finished syncing. Try again.";
    case "stale_selection":
    case "history_changed":
    case "selection_changed":
      return "The selected cards or their History changed. Select the cards again before sharing.";
    case "unconfirmed_history":
      return "Muse could not confirm the attached cards’ History. Reopen the canvas and select the cards again.";
    case "unconfirmed_canvas":
      return "Muse could not confirm this canvas and its History finished syncing. Reopen it online and resolve any pending changes before sharing.";
    case "request_conflict":
    case "grant_revision_changed":
    case "grant_changed":
    case "stale_grant":
    case "grant_inactive":
    case "request_reused":
      return "Access changed on another device. Review the current access and try again.";
    case "replacement_pending":
      return "An import is still being verified. Finish it on the device where it started, or import a copy.";
    case "baseline_unavailable":
    case "baseline_source_required":
    case "baseline_mismatch":
    case "stale_enrollment":
    case "ineligible":
    case "enrolling":
    case "canvas_private":
    case "enrollment_required":
      return "Agent edits on this older canvas need a verified copy. Recover it from the original export or an export from a device with all its cards and History.";
    case "protected_work":
    case "runs_in_progress":
    case "local_work":
      return "Resolve pending generation work on the affected cards before trying Undo again.";
    case "local_guard_unavailable":
      return "Muse could not check this device for protected work. Reopen the canvas online and try again.";
    case "undo_pending":
      return "An earlier Undo is still being checked on this device. Reopen Activity to confirm it first.";
    case "target_changed":
    case "targets_changed":
    case "conflict":
    case "undo_conflict":
    case "superseded":
      return "The affected cards have changed. Use Show to review them.";
    case "expired":
    case "undo_expired":
      return "The time to undo this change has expired.";
    case "undo_unavailable":
      return "This agent change is no longer available to undo. Refresh Activity for its current status.";
    case "unavailable":
      return "Agent access is unavailable for this canvas.";
    case "library_access":
      return "This connection has library access. Disconnect it to revoke access.";
    case "edit_unavailable":
      return "Edit access is unavailable on this Muse server.";
    case "store_changed":
    case "store_reset":
      return "The Muse store changed. Reopen the canvas to check access.";
    default:
      return "Muse could not complete this request. Refresh and try again.";
  }
}
