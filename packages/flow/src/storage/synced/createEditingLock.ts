import { atom } from "nanostores";
import type { LockManagerLike } from "@/storage/types";
import { isRecord } from "@/utils/isRecord";
import { SYNC_EDITING_LOCK_PREFIX } from "./constants";
import { createSyncTabChannel } from "./createSyncTabChannel";
import type {
  EditingHold,
  EditingLock,
  EditingLockOptions,
  ExclusiveEditing,
} from "./types";

/** What a tab holds without Web Locks, or when the browser refused the request. */
const NO_HOLD = {
  release: () => undefined,
  letGo: () => undefined,
  takeAgain: () => Promise.resolve(),
} satisfies EditingHold;

/** A sign-out's exclusive request without Web Locks: granted at once, holding nothing. */
const NO_EXCLUSIVE = {
  granted: Promise.resolve(),
  release: () => undefined,
} satisfies ExclusiveEditing;

/**
 * The tab's shared hold of `name`, holding the lock until `letGo` (the
 * resolver of the granted callback's promise, `letGoFirst` at first).
 * `takeAgain` waits in line for a new shared hold, and `release` lets go for
 * good, a wait still in line included.
 */
function keptHold(
  locks: LockManagerLike,
  name: string,
  letGoFirst: () => void
): EditingHold {
  let letGoNow: (() => void) | null = letGoFirst;
  let released = false;
  let asking: { again: Promise<void>; line: AbortController } | null = null;

  const letGo = (): void => {
    letGoNow?.();
    letGoNow = null;
  };

  const ask = (): Promise<void> => {
    const line = new AbortController();
    const again = new Promise<void>((resolve) => {
      locks
        .request(name, { mode: "shared", signal: line.signal }, () => {
          asking = null;
          if (released) {
            resolve();
            return;
          }
          return new Promise<void>((letGoAgain) => {
            letGoNow = letGoAgain;
            resolve();
          });
        })
        .catch((error: unknown) => {
          asking = null;
          if (!line.signal.aborted) {
            console.warn(
              `flow: the editing lock ${name} could not be taken again; this tab edits without it`,
              error
            );
          }
          resolve();
        });
    });
    asking = { again, line };
    return again;
  };

  return {
    release: () => {
      released = true;
      asking?.line.abort();
      letGo();
    },
    letGo,
    takeAgain: () => {
      if (released || letGoNow !== null) {
        return Promise.resolve();
      }
      return asking?.again ?? ask();
    },
  };
}

/**
 * One storage's side of the editing lock, the Web Lock
 * `flow:editing:<personId>` (sync spec §12, "The editing lock" and
 * "Sign-out"). Every tab of a person holds it shared from its start-up on,
 * and opens their database only under it; a sign-out asks for it
 * exclusively (`askExclusive`), and only then lets go of its tab's shared
 * hold (`letGo`), which a canceled sign-out takes again (`takeAgain`). A
 * shared request with `ifAvailable` that answers none therefore means a
 * sign-out holds the lock or waits for it: the tab sets `$signingOut` (the
 * app shows "Signing out…"), edits nothing, makes a second shared request
 * that waits in line, and listens on the person's channel. The grant of
 * that wait (the signing-out tab let go with no message: it died) and that
 * sign-out's `sign-out-canceled` (the tab holds no shared hold) each
 * reload the tab, once, through `reload`. A wait leaves the line and the
 * channel closes, reloading nothing, once `signal` aborts (the storage
 * closed); a sign-out's exclusive request lets go then too. Another tab's
 * `signing-out` sets `$signingOut` through `setSigningOut`, and its
 * `sign-out-canceled` clears it for a tab that kept its hold; such a tab
 * also waits in line behind the sign-out's exclusive request
 * (`whenSignOutGone`), whose grant tells it the request left the line with
 * no message (its page died). Without Web
 * Locks there is no editing lock: `hold` answers a hold of nothing,
 * `underWay` false, and `askExclusive` is granted at once; so it is,
 * logged, when the browser refuses a shared request.
 */
export function createEditingLock({
  locks,
  reload,
  signal,
  channel,
}: EditingLockOptions): EditingLock {
  const $signingOut = atom(false);
  /** People whose lock this tab already waits for: one wait each. */
  const waiting = new Set<string>();
  let reloaded = false;

  const nameOf = (personId: string): string =>
    `${SYNC_EDITING_LOCK_PREFIX}${personId}`;

  /** The wait's grant and the cancel's message can both come: the page reloads once. */
  const reloadOnce = (): void => {
    if (!reloaded) {
      reloaded = true;
      reload();
    }
  };

  const signOutFound = (lockManager: LockManagerLike, personId: string) => {
    $signingOut.set(true);
    if (waiting.has(personId) || signal.aborted) {
      return;
    }
    waiting.add(personId);
    lockManager
      .request(nameOf(personId), { mode: "shared", signal }, () => {
        reloadOnce();
      })
      .catch((error: unknown) => {
        if (!signal.aborted) {
          console.warn(
            `flow: the wait for ${nameOf(personId)} was refused; this tab stays on "Signing out…" until the page reloads`,
            error
          );
        }
      });
    const theirs = createSyncTabChannel({ channel, personId });
    theirs.onSignOut((type) => {
      if (type === "sign-out-canceled") {
        reloadOnce();
      }
    });
    signal.addEventListener("abort", () => theirs.close(), { once: true });
  };

  const hold = async (
    personId: string
  ): Promise<EditingHold | "signing-out"> => {
    if ($signingOut.get()) {
      return "signing-out";
    }
    if (locks === null) {
      return NO_HOLD;
    }
    let letGo: () => void = () => undefined;
    const kept = new Promise<void>((resolve) => {
      letGo = resolve;
    });
    let granted: boolean;
    try {
      granted = await new Promise<boolean>((resolve, reject) => {
        locks
          .request(
            nameOf(personId),
            { mode: "shared", ifAvailable: true },
            (lock) => {
              resolve(lock !== null);
              return lock === null ? undefined : kept;
            }
          )
          .catch(reject);
      });
    } catch (error) {
      console.warn(
        `flow: the editing lock ${nameOf(personId)} was refused; this tab edits without it`,
        error
      );
      return NO_HOLD;
    }
    if (!granted) {
      signOutFound(locks, personId);
      return "signing-out";
    }
    return keptHold(locks, nameOf(personId), letGo);
  };

  const underWay = async (personId: string): Promise<boolean> => {
    if (locks === null) {
      return false;
    }
    let free: boolean;
    try {
      free = await locks.request(
        nameOf(personId),
        { mode: "shared", ifAvailable: true },
        (lock) => lock !== null
      );
    } catch (error) {
      console.warn(
        `flow: the editing lock ${nameOf(personId)} was refused; no sign-out is taken to be under way`,
        error
      );
      return false;
    }
    if (!free) {
      signOutFound(locks, personId);
    }
    return !free;
  };

  const holdStrict = async (
    personId: string,
    attempt: AbortSignal
  ): Promise<() => void> => {
    const lifetime =
      signal === attempt ? signal : AbortSignal.any([signal, attempt]);
    lifetime.throwIfAborted();
    if (locks === null || $signingOut.get()) {
      throw new Error(
        "A shared account lock is required to view the saved copy"
      );
    }
    const granted = Promise.withResolvers<() => void>();
    const kept = Promise.withResolvers<void>();
    const release = (): void => {
      kept.resolve();
      lifetime.removeEventListener("abort", canceled);
    };
    const canceled = (): void => {
      release();
      granted.reject(lifetime.reason);
    };
    lifetime.addEventListener("abort", canceled, { once: true });
    const name = nameOf(personId);
    try {
      locks
        .request(name, { mode: "shared", ifAvailable: true }, (lock) => {
          if (lifetime.aborted) {
            return;
          }
          if (!isRecord(lock) || lock.name !== name || lock.mode !== "shared") {
            granted.reject(
              new Error("The account is in use by a pending sign-out")
            );
            return;
          }
          granted.resolve(release);
          return kept.promise;
        })
        .catch(granted.reject);
      return await granted.promise;
    } catch (error) {
      release();
      throw error;
    }
  };

  const askExclusive = (personId: string): ExclusiveEditing => {
    if (locks === null) {
      return NO_EXCLUSIVE;
    }
    const line = new AbortController();
    let letGo: () => void = () => undefined;
    const kept = new Promise<void>((resolve) => {
      letGo = resolve;
    });
    let released = false;
    const release = (): void => {
      if (!released) {
        released = true;
        line.abort();
        letGo();
      }
    };
    const granted = new Promise<void>((resolve, reject) => {
      locks
        .request(
          nameOf(personId),
          { mode: "exclusive", signal: line.signal },
          () => {
            resolve();
            return kept;
          }
        )
        .catch(reject);
    });
    // Whoever awaits `granted` hears a refusal; a release's abort is no one's failure.
    granted.catch(() => undefined);
    signal.addEventListener("abort", release, { once: true });
    return { granted, release };
  };

  const whenSignOutGone = (personId: string, gone: () => void) => {
    if (locks === null) {
      return () => undefined;
    }
    const line = new AbortController();
    const stop = (): void => line.abort();
    signal.addEventListener("abort", stop, { once: true });
    locks
      .request(
        nameOf(personId),
        { mode: "shared", signal: line.signal },
        () => {
          // Granted beside this tab's own hold: the exclusive request ahead of
          // it has left the line (not the storage's end, which releases that
          // request too). Returning lets go of this extra hold at once.
          signal.removeEventListener("abort", stop);
          if (!signal.aborted) {
            gone();
          }
        }
      )
      .catch((error: unknown) => {
        signal.removeEventListener("abort", stop);
        if (!line.signal.aborted) {
          console.warn(
            `flow: the wait behind a sign-out for ${nameOf(personId)} was refused; this tab stays inert until that sign-out is canceled`,
            error
          );
        }
      });
    return stop;
  };

  return {
    $signingOut,
    hold,
    holdStrict,
    underWay,
    setSigningOut: (value) => $signingOut.set(value),
    askExclusive,
    whenSignOutGone,
  };
}
