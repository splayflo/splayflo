import type { CurrentSignOutDeps, CurrentSignOutResult } from "./types";

/**
 * The sign-out from "This browser was last used by …" (sync spec §12): it
 * makes the canvas saves (`unsaved` stops it, unless `skipSave`), records
 * any clean protected scope, and signs the session's person out with the
 * server (`failed` stops it). It then forgets the authorized local data
 * only when this device holds nothing of theirs that is not
 * on the server (`forget`, with `onlyIfClean`): a database holding anything
 * unsent, or a file offer due, is kept until that person signs in and out
 * again. The server's session has ended for every tab of this browser, so
 * the other tabs are told either way. A `forget` that rejects (a browser that
 * cannot list its databases, where the registry lost the person's entry)
 * deletes nothing: the page stays and answers `unlisted`, to say so;
 * otherwise it reloads.
 */
export async function signOutCurrentPerson(
  deps: CurrentSignOutDeps
): Promise<CurrentSignOutResult> {
  if (!deps.skipSave && (await deps.idle()).failed) {
    return "unsaved";
  }
  let decision: "authorized" | "kept" | "legacy" | "unreadable" = "legacy";
  if (deps.authorize !== undefined && deps.complete !== undefined) {
    try {
      decision = await deps.authorize();
    } catch (error) {
      console.warn(
        "muse: this person's local data could not be checked before sign-out",
        error
      );
      decision = "unreadable";
    }
  }
  if (!(await deps.request())) {
    return "failed";
  }
  let judged = decision !== "unreadable";
  try {
    if (decision === "authorized") {
      await deps.complete?.();
    } else if (decision === "legacy") {
      await deps.forget();
    }
  } catch (error) {
    console.warn(
      "muse: signed out, but the person's data on this browser could not be judged, so none was deleted",
      error
    );
    judged = false;
  }
  deps.signedOut();
  if (!judged) {
    return "unlisted";
  }
  deps.reload();
  return "left";
}
