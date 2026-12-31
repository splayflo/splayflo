import { SignOutBusyError } from "@splayflo/flow";
import { stopsSignOut } from "./stopsSignOut";
import type {
  AccountSignOutDeps,
  SignOutEnd,
  SignOutFound,
  SignOutOutcome,
} from "./types";

/**
 * This tab's sign-out (sync spec §12, "Sign-out", row 15), in its order:
 * 1. `beginSignOut()` closes this tab's canvases and waits for every other
 *    tab of the person to flush and let go (`SignOutBusyError`: `busy`);
 * 2. `idle()` (a failed save: `unsaved`, unless `skipSave`);
 * 3. `pending()` pushes, offers and counts; anything not on the server, or a
 *    check that could not ask the server, stops it at `confirm`, which holds
 *    the sign-out while the person decides: "Sign out anyway" goes on from
 *    here, without asking `pending()` again. Protected work records the
 *    authorized local state here; legacy storage uses `clearSignOut()`;
 * 4. `POST /api/auth/sign-out` (`request`; a failure: `failed`);
 * 5. Confirm the protected decision, or `forget(personId)` for legacy data,
 *    to delete the person's authorized database and upload entries,
 *    then the forced cleanup pass (`grace: 0`) deletes every file nothing
 *    left on the browser refers to; then `muse:person` goes when it names
 *    the person (`clearStoredPerson`) if cleanup was safe, so the next person to sign in here
 *    is not told "This browser was last used by …" (row 15: a shared
 *    browser keeps nothing of the person);
 * 6. the other tabs are told (`signedOut`) and the page reloads.
 * Every stop or failure before step 5 calls `cancelSignOut()`: this tab
 * takes edits again and reopens its canvases, the other tabs come back. A
 * cancel that rejects is answered as `cancelFailed`, since the sign-out may
 * then finish at a later page load. From step 5 on nothing cancels: the
 * server has signed out, so a `forget` that fails is logged, runs no cleanup
 * pass, and the page still reloads. Protected recovery requires a recorded
 * reply and the same local state.
 */
export async function signOutOfAccount(
  deps: AccountSignOutDeps
): Promise<SignOutOutcome> {
  const { account } = deps;

  const stop = async (
    end: Exclude<SignOutEnd, "left">
  ): Promise<SignOutOutcome> => {
    try {
      await account.cancelSignOut();
      return { end, cancelFailed: false };
    } catch (error) {
      console.warn(
        "muse: the sign-out was stopped, but its mark could not be cleared; a later page load may finish it",
        error
      );
      return { end, cancelFailed: true };
    }
  };

  try {
    await account.beginSignOut();
  } catch (error) {
    return await stop(error instanceof SignOutBusyError ? "busy" : "failed");
  }

  const saved = await deps.idle();
  if (saved.failed && !deps.skipSave) {
    return await stop("unsaved");
  }

  let found: SignOutFound;
  try {
    found = await account.pending();
  } catch (error) {
    console.warn("muse: the sign-out could not count what is pending", error);
    return await stop("failed");
  }
  const discard = stopsSignOut(found);
  if (discard && !(await deps.confirm(found))) {
    return await stop("stayed");
  }
  let protectedPurge = false;
  try {
    if (
      account.authorizeSignOut !== undefined &&
      account.completeSignOut !== undefined
    ) {
      const decision = await account.authorizeSignOut(deps.personId, {
        onlyIfClean: !discard,
      });
      if (decision === "kept") {
        return await stop("failed");
      }
      protectedPurge = decision === "authorized";
    }
    if (!protectedPurge) {
      await account.clearSignOut();
    }
  } catch (error) {
    console.warn("muse: the sign-out could not record its check", error);
    return await stop("failed");
  }

  if (!(await deps.request())) {
    return await stop("failed");
  }

  let clearStoredPerson = !protectedPurge;
  try {
    const result = protectedPurge
      ? await account.completeSignOut?.(deps.personId)
      : await account.forget(deps.personId);
    if (result === "kept") {
      clearStoredPerson = false;
    }
    if (result === "forgotten") {
      clearStoredPerson = true;
      const pass = await deps.collectGarbage({ grace: 0, force: true });
      if (!pass.ran) {
        console.warn(
          "muse: signed out, but the forced cleanup pass did not run; the person's files stay on this browser until a later pass can judge them",
          pass
        );
      }
    }
  } catch (error) {
    console.warn(
      "muse: signed out, but this browser could not finish deleting the person's authorized copy",
      error
    );
  }
  if (clearStoredPerson) {
    deps.clearStoredPerson(deps.personId);
  }
  deps.signedOut();
  deps.reload();
  return { end: "left", cancelFailed: false };
}
