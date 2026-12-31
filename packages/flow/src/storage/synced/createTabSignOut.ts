import { SignOutBusyError } from "@/storage/errors";
import { SIGN_OUT_LOCK_WAIT_MS } from "./constants";
import type {
  ExclusiveEditing,
  SignOutTab,
  SyncPersonEntry,
  TabSignOut,
  TabSignOutDeps,
} from "./types";
import { updateSyncPerson } from "./updateSyncPerson";

/** This tab's own sign-out, from `beginSignOut` until its `cancelSignOut` (or the page's end). */
type OwnSignOut = {
  /** The tab, once `beginSignOut` has it. */
  tab: SignOutTab | null;
  /** The exclusive request, once asked. */
  exclusive: ExclusiveEditing | null;
  /** The cancel under way: a second `cancelSignOut` answers it. */
  canceling: Promise<void> | null;
  /** The canvases `beginSignOut` closed in place, which the cancel reopens. */
  closed: string[];
  /** Ends `beginSignOut`'s wait for those canvases to close (the cancel). */
  stopClosing: () => void;
  /** Resolves once the cancel has left the inert state and reopened those canvases (`afterSignOut`). */
  ended: Promise<void>;
  end: () => void;
};

/** Another tab's sign-out this tab heard, from its `signing-out` until its `sign-out-canceled`. */
type HeardSignOut = {
  /** This tab let go of its hold and reloaded into "Signing out…". */
  letGo: boolean;
  /** Takes this tab's wait behind the sign-out's exclusive request out of the line. */
  stopWaiting: (() => void) | null;
  /** The canvases this tab closed in place for that sign-out, which its end reopens. */
  closed: string[];
  /** Resolves once the tab has come back and reopened those canvases (`afterSignOut`); never for a tab that let go (it reloads). */
  ended: Promise<void>;
  end: () => void;
};

/**
 * One tab's side of sign-out (sync spec §12, "Sign-out" steps 1 and 3 and
 * the cancel; §7, `AccountHandle`). Each side closes the tab's canvases
 * before it goes on (`canvases`: `closeFlowCanvas` for each canvas the tab
 * has a session on, as Replace closes one: its editor unmounts, saving its
 * last edit, and releases its lease; then each session's `whenClosed`), so
 * no lease is left to write once the sign-out counts; its end reopens
 * exactly the canvases it closed, once the tab has left the inert state. A
 * canvas closed in place already (a Replace or a delete waiting on its
 * session) is waited for too, but left to its closer.
 * - `beginSignOut()` starts the tab when it is not up, closes its canvases
 *   and waits for them, then, in this order, marks the person's registry
 *   entry `signingOut: { cleared: false }`, posts `signing-out` on the tab
 *   channel, asks for the editing lock exclusively, and only then lets go of
 *   the tab's shared hold, so a tab loading in between finds the request
 *   queued. It resolves once the lock is held exclusively (every other tab
 *   has closed its canvases, flushed and let go). Each wait is bounded: a
 *   canvas still open `SIGN_OUT_LOCK_WAIT_MS` after the close, or a lock not
 *   come that long after it asked, rejects with `SignOutBusyError` (the
 *   request then stays for `cancelSignOut`, which reopens the canvases).
 *   From its call the tab is inert (`inert()`); its own `$signingOut` stays
 *   false (the app drives its own sign-out screens). It rejects at once,
 *   starting nothing, while a sign-out is under way (this tab's, or
 *   another's: `$signingOut`). Without Web Locks it waits for no tab.
 * - `clearSignOut()` records `cleared: true` on the mark; it rejects with no
 *   sign-out of this tab under way.
 * - `cancelSignOut()` takes the exclusive request out of the line, or lets
 *   go of the lock if it came, takes the tab's shared hold again (waiting in
 *   line), and leaves the inert state; then it reopens the canvases
 *   `beginSignOut` closed, clears the mark and posts `sign-out-canceled`,
 *   which it posts even when the registry refused the write (it then
 *   rejects), so the other tabs come back. A cancel while `beginSignOut`
 *   still starts the tab, waits for its canvases or writes the mark stops it
 *   there (`beginSignOut` rejects, having posted and asked nothing). A
 *   second call answers the first; with nothing begun it does nothing.
 * - `afterSignOut()` answers at once while no sign-out keeps this tab
 *   inert; during its own, once its cancel has left the inert state and
 *   reopened the canvases it closed; during another tab's, once this tab
 *   has come back (at `sign-out-canceled`, or that sign-out gone) and
 *   reopened the canvases it closed for it; and never for a sign-out that
 *   goes on, or one this tab let go for (the page reloads). The storage's
 *   uses that open a canvas (`lastOpened`, `setLastOpened`) wait on it,
 *   since an editor mounting meanwhile could take no lease.
 * - `reopenCanvas(id)` reopens a canvas something else closed in place (a
 *   Replace): at once, or, while a sign-out keeps the tab inert, at that
 *   sign-out's end with the canvases it closed, since an editor mounting
 *   then could take no lease (a sign-out that goes on reloads the page).
 * - `heard(type)`, another tab's message: at `signing-out` the tab turns
 *   inert and sets `$signingOut` (the app shows "Signing out…"), waits in
 *   line behind the sign-out's exclusive request
 *   (`editing.whenSignOutGone`), closes its canvases and waits for them
 *   (with no bound of its own: the signing-out tab's decides), then runs
 *   `idle()`; when it answers `{ failed: false }` and no cancel came
 *   meanwhile, the tab takes its wait out of the line and is stopped for
 *   good (`stop`: its client, channel, write queue, live copies, connection,
 *   then its hold), so nothing it does before the reload's navigation
 *   commits writes a row; then it lets go of its shared hold and reloads
 *   into "Signing out…", its changes all rows. A tab whose canvases have
 *   not closed, or whose `idle()` failed, keeps its hold and its page. At
 *   `sign-out-canceled`, or at that wait's grant, whichever comes first
 *   (the grant means the exclusive request left the line: canceled, or its
 *   page died with no message), such a tab leaves the inert state without
 *   reloading, so its failing batch is still retried, and reopens its
 *   canvases; a message that comes first takes the wait out of the line. A
 *   tab that let go is reloading already (the page it reloads into waits in
 *   line and reloads at the cancel: `createEditingLock`).
 *   Without Web Locks nothing waits for the tab, and a reload would clear
 *   the mark (`recover` takes no sign-out to be under way), so it lets go of
 *   nothing and stays inert until the app's `signed-out` reload or the
 *   cancel. The signing-out tab ignores both.
 */
export function createTabSignOut(deps: TabSignOutDeps): TabSignOut {
  const { localStorage, locks, timers, editing, canvases } = deps;
  let own: OwnSignOut | null = null;
  let heardFrom: HeardSignOut | null = null;

  const mark = async (
    personId: string,
    signingOut: SyncPersonEntry["signingOut"]
  ): Promise<void> => {
    await updateSyncPerson(localStorage, locks, personId, (entry) => ({
      ...entry,
      signingOut,
    }));
  };

  /** `beginSignOut` goes on only while its sign-out was not canceled meanwhile. */
  const goOn = (state: OwnSignOut): void => {
    if (own !== state || state.canceling !== null) {
      throw new Error("The sign-out was canceled");
    }
  };

  /**
   * Closes in place every canvas this tab has a session on: the ids it
   * closed itself, which its end reopens, and the wait for every session to
   * close. A canvas closed in place already (a Replace or a delete waiting
   * on its session) is waited for and left to its closer, whose reopen
   * comes through `reopenCanvas`.
   */
  const closeCanvases = (): { closed: string[]; closing: Promise<void> } => {
    const ids = canvases.open();
    const closed: string[] = [];
    for (const canvasId of ids) {
      if (canvases.close(canvasId)) {
        closed.push(canvasId);
      }
    }
    return {
      closed,
      closing: Promise.all(ids.map((id) => canvases.whenClosed(id))).then(
        () => undefined
      ),
    };
  };

  const withinWait = (granted: Promise<void>): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      const stop = timers.start(() => {
        reject(new SignOutBusyError());
      }, SIGN_OUT_LOCK_WAIT_MS);
      granted.then(
        () => {
          stop();
          resolve();
        },
        (error: unknown) => {
          stop();
          reject(error);
        }
      );
    });

  const beginSignOut = async (): Promise<void> => {
    if (own !== null || editing.$signingOut.get()) {
      throw new Error("A sign-out is already under way on this browser");
    }
    let stopClosing: () => void = () => undefined;
    const closingStopped = new Promise<void>((resolve) => {
      stopClosing = resolve;
    });
    let end: () => void = () => undefined;
    const ended = new Promise<void>((resolve) => {
      end = resolve;
    });
    const state: OwnSignOut = {
      tab: null,
      exclusive: null,
      canceling: null,
      closed: [],
      stopClosing,
      ended,
      end,
    };
    own = state;
    const tab = await deps.started();
    goOn(state);
    state.tab = tab;
    // First: once they have closed, no lease is left to write after the
    // count (§12). A cancel ends the wait.
    const { closed, closing } = closeCanvases();
    state.closed.push(...closed);
    await withinWait(Promise.race([closing, closingStopped]));
    goOn(state);
    await mark(tab.personId, { cleared: false });
    goOn(state);
    tab.channel.postSignOut("signing-out");
    // Asked before the hold goes: a tab loading in between finds it queued.
    state.exclusive = editing.askExclusive(tab.personId);
    tab.editing.letGo();
    await withinWait(state.exclusive.granted);
  };

  const clearSignOut = async (): Promise<void> => {
    const tab = own?.tab ?? null;
    if (tab === null) {
      throw new Error("No sign-out is under way in this tab");
    }
    await mark(tab.personId, { cleared: true });
  };

  const cancel = async (state: OwnSignOut): Promise<void> => {
    state.stopClosing();
    state.exclusive?.release();
    const { tab } = state;
    await tab?.editing.takeAgain();
    own = null;
    // Once the tab takes edits: each remounted editor takes its lease.
    for (const canvasId of state.closed) {
      canvases.reopen(canvasId);
    }
    state.end();
    if (tab === null) {
      return;
    }
    try {
      await mark(tab.personId, null);
    } finally {
      tab.channel.postSignOut("sign-out-canceled");
    }
  };

  const cancelSignOut = (): Promise<void> => {
    const state = own;
    if (state === null) {
      return Promise.resolve();
    }
    state.canceling ??= cancel(state);
    return state.canceling;
  };

  /** The tab that kept its hold comes back: the sign-out was canceled, or its exclusive request left the line. */
  const comeBack = (round: HeardSignOut): void => {
    if (heardFrom !== round) {
      return;
    }
    heardFrom = null;
    round.stopWaiting?.();
    editing.setSigningOut(false);
    // Once the tab takes edits: each remounted editor takes its lease.
    for (const canvasId of round.closed) {
      canvases.reopen(canvasId);
    }
    round.end();
  };

  const letGoOnceFlushed = async (round: HeardSignOut): Promise<void> => {
    const tab = await deps.started();
    if (heardFrom !== round) {
      return;
    }
    // In line from the start: the sign-out may go, its page dead with no
    // message, while this tab still waits for its canvases or its idle().
    const stopWaiting = editing.whenSignOutGone(tab.personId, () =>
      comeBack(round)
    );
    round.stopWaiting = stopWaiting;
    // Closed before the flush, so no lease is left to write after it (§12).
    const { closed, closing } = closeCanvases();
    round.closed.push(...closed);
    await closing;
    const { failed } = await deps.idle();
    if (heardFrom !== round || locks === null || failed) {
      return;
    }
    round.letGo = true;
    stopWaiting();
    // Stopped first: the page runs until the reload's navigation commits,
    // and a write it makes meanwhile must land nowhere (§12: once the
    // exclusive lock comes, no other tab can edit).
    deps.stop();
    tab.editing.letGo();
    deps.reload();
  };

  const reopenCanvas: TabSignOut["reopenCanvas"] = (canvasId) => {
    const waiting = own?.closed ?? heardFrom?.closed ?? null;
    if (waiting === null) {
      canvases.reopen(canvasId);
    } else if (!waiting.includes(canvasId)) {
      waiting.push(canvasId);
    }
  };

  const heard: TabSignOut["heard"] = (type) => {
    if (own !== null) {
      return;
    }
    if (type === "signing-out") {
      if (heardFrom !== null) {
        return;
      }
      let end: () => void = () => undefined;
      const ended = new Promise<void>((resolve) => {
        end = resolve;
      });
      const round: HeardSignOut = {
        letGo: false,
        stopWaiting: null,
        closed: [],
        ended,
        end,
      };
      heardFrom = round;
      editing.setSigningOut(true);
      letGoOnceFlushed(round).catch((error: unknown) => {
        console.warn(
          "flow: this tab could not flush for another tab's sign-out; it keeps its editing hold",
          error
        );
      });
      return;
    }
    if (heardFrom === null || heardFrom.letGo) {
      return;
    }
    comeBack(heardFrom);
  };

  return {
    beginSignOut,
    clearSignOut,
    cancelSignOut,
    inert: () => own !== null || heardFrom !== null,
    afterSignOut: () => own?.ended ?? heardFrom?.ended ?? Promise.resolve(),
    reopenCanvas,
    heard,
  };
}
