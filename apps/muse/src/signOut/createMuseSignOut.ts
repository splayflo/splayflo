import { atom } from "nanostores";
import type { OfflineSignOutSettlement } from "@/offline/types";
import { clearStoredPerson } from "@/session/clearStoredPerson";
import { SAVE_WAIT_MS } from "@/session/constants";
import { idleWithin } from "@/session/idleWithin";
import type { FetchFn, LeaveOptions } from "@/session/types";
import { sendSignOutRequest } from "./sendSignOutRequest";
import { signOutCurrentPerson } from "./signOutCurrentPerson";
import { signOutOfAccount } from "./signOutOfAccount";
import type {
  CurrentSignOutResult,
  MuseSignOut,
  MuseSignOutDeps,
  SignOutFound,
  SignOutOutcome,
  SignOutState,
} from "./types";

const deferLeaving = () => undefined;

/**
 * The page's sign-outs (sync spec §12), reading the storage and the session
 * only when they run, so building it reads nothing. `start` runs the
 * account's six steps (`signOutOfAccount`), one at a time, never while
 * another tab's sign-out parks this one (`$signingOut`), and never for the
 * development identity, which has no sign-out (its local database is never
 * forgotten). `$state` follows it for the gate's "Signing out…" screen:
 * `signing-out` from its first step until the page reloads, `stopped` while
 * step 3's stop waits for `answer` (and, once the person stays, until the
 * cancel has ended), `idle` again once it was canceled.
 * `signOutCurrent` is the "This browser was last used by …" sign-out
 * (`signOutCurrentPerson`), run only once `recoverWithoutPerson` has ended.
 * Both wait at most `SAVE_WAIT_MS` for the canvas saves, and send the
 * sign-out with this tab's person. `recoverWithoutPerson` runs the
 * account's `recover` once per page where the storage never starts (no
 * person named), with the session's `whenKnown()`; it removes `muse:person`
 * when it names a person that recover forgot, and on "This browser was last
 * used by …" about that person asks the check again (`retry`).
 */
export function createMuseSignOut(deps: MuseSignOutDeps): MuseSignOut {
  // Looked up per call, so a test's spy on the global fetch is seen.
  const fetchFn: FetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init));
  const reload = deps.reload ?? (() => window.location.reload());
  const $state = atom<SignOutState>({ kind: "idle" });
  let answerStop: (goOn: boolean) => void = () => undefined;
  let currentSignOut: {
    personId: string;
    work: Promise<CurrentSignOutResult>;
  } | null = null;

  const idle = () => idleWithin(() => deps.storage().idle(), SAVE_WAIT_MS);
  const request = (personId: string) =>
    sendSignOutRequest({
      fetchFn,
      personId,
    });
  const signedOut = () => {
    deps.session().postSignedOut();
  };

  async function fenced<T>(
    personId: string,
    verifyOwner: () => boolean,
    run: (send: () => Promise<boolean>) => Promise<T>
  ) {
    const session = deps.session();
    let started = false;
    const result = await deps.admission().withSignOut(async (operation) => {
      started = true;
      session.postSignOutStarted?.();
      const settlement: { result: OfflineSignOutSettlement } = {
        result: "canceled",
      };
      const send = async () => {
        if (!(verifyOwner() && (await operation.markDispatched()))) {
          return false;
        }
        settlement.result = "uncertain";
        if (verifyOwner() && (await request(personId))) {
          settlement.result = "confirmed";
          return true;
        }
        return false;
      };
      try {
        return {
          value: await run(send),
          confirmed: settlement.result === "confirmed",
        };
      } finally {
        await operation.settle(settlement.result);
      }
    });
    if (result.kind !== "complete") {
      if (started) {
        session.postSignOutSettled?.();
      }
      return null;
    }
    if (result.value.confirmed) {
      signedOut();
    } else {
      session.postSignOutSettled?.();
    }
    return result.value.value;
  }

  let recovering: Promise<void> | null = null;
  const recoverWithoutPerson = (): Promise<void> => {
    recovering ??= (async () => {
      const known = await deps.session().whenKnown();
      // A page that loads signed in has named its person by the time the
      // check's answer is known: its storage starts and recovers itself.
      if (deps.session().$tabPerson.get() !== null) {
        return;
      }
      try {
        const forgotten = await deps.storage().account.recover(known);
        // A sign-out cut off after step 4 that this recover finished leaves
        // no record of the person (row 15), and a page that asked "This
        // browser was last used by …" about them asks again.
        for (const personId of forgotten) {
          clearStoredPerson(personId);
        }
        const state = deps.session().$state.get();
        if (
          state.kind === "person-changed" &&
          forgotten.includes(state.stored.id)
        ) {
          await deps.session().retry();
        }
      } catch (error) {
        console.warn(
          "muse: a sign-out or forget a page left half-done could not be finished; the next page load tries again",
          error
        );
      }
    })();
    return recovering;
  };

  const confirm = (found: SignOutFound): Promise<boolean> =>
    new Promise<boolean>((resolve) => {
      answerStop = (goOn) => {
        answerStop = () => undefined;
        // Staying keeps the stop showing while the cancel runs: the tab
        // takes edits again only once it has ended.
        if (goOn) {
          $state.set({ kind: "signing-out" });
        }
        resolve(goOn);
      };
      $state.set({ kind: "stopped", found });
    });

  const signOutCurrentOnce = async (
    currentId: string,
    options?: LeaveOptions
  ): Promise<CurrentSignOutResult> => {
    // Never beside this page's recover: both may forget this person.
    await recoverWithoutPerson();
    const { account, media } = deps.storage();
    const { authorizeSignOut, completeSignOut } = account;
    const verifyOwner = () => {
      const state = deps.session().$state.get();
      return state.kind === "person-changed" && state.current.id === currentId;
    };
    if (!verifyOwner()) {
      return "failed";
    }
    const outcome = await fenced(currentId, verifyOwner, (request) =>
      signOutCurrentPerson({
        authorize:
          authorizeSignOut === undefined
            ? undefined
            : () =>
                verifyOwner()
                  ? authorizeSignOut(currentId, {
                      onlyIfClean: true,
                      detached: true,
                    })
                  : Promise.resolve("kept"),
        complete:
          completeSignOut === undefined
            ? undefined
            : async () => {
                const result = await completeSignOut(currentId);
                if (result === "forgotten") {
                  await media.collectGarbage({ grace: 0, force: true });
                }
                return result;
              },
        forget: () => account.forget(currentId, { onlyIfClean: true }),
        idle,
        skipSave: options?.skipSave === true,
        request,
        signedOut: deferLeaving,
        reload: deferLeaving,
      })
    );
    if (outcome === "left") {
      reload();
    }
    return outcome ?? "failed";
  };

  return {
    $state,
    get $signingOut() {
      return deps.storage().account.$signingOut;
    },
    start: async (options?: LeaveOptions) => {
      const person = deps.session().$tabPerson.get();
      const { account, media } = deps.storage();
      if (
        person === null ||
        person.development ||
        $state.get().kind !== "idle" ||
        account.$signingOut.get()
      ) {
        return null;
      }
      const verifyOwner = () => {
        const state = deps.session().$state.get();
        return state.kind === "signed-in" && state.me.id === person.id;
      };
      const authorize = account.authorizeSignOut;
      if (!verifyOwner()) {
        return null;
      }
      $state.set({ kind: "signing-out" });
      const result = await fenced(person.id, verifyOwner, (request) =>
        signOutOfAccount({
          account:
            authorize === undefined
              ? account
              : {
                  ...account,
                  authorizeSignOut: (id, purgeOptions) =>
                    verifyOwner()
                      ? authorize(id, purgeOptions)
                      : Promise.resolve("kept"),
                },
          collectGarbage: (gcOptions) => media.collectGarbage(gcOptions),
          personId: person.id,
          idle,
          skipSave: options?.skipSave === true,
          confirm,
          request,
          clearStoredPerson,
          signedOut: deferLeaving,
          reload: deferLeaving,
        })
      );
      const outcome: SignOutOutcome = result ?? {
        end: "failed",
        cancelFailed: false,
      };
      if (outcome.end !== "left") {
        $state.set({ kind: "idle" });
      } else {
        reload();
      }
      return outcome;
    },
    answer: (goOn) => {
      answerStop(goOn);
    },
    signOutCurrent: async (currentId, options) => {
      if (currentSignOut !== null) {
        return currentSignOut.personId === currentId
          ? await currentSignOut.work
          : "failed";
      }
      const work = signOutCurrentOnce(currentId, options).finally(() => {
        currentSignOut = null;
      });
      currentSignOut = { personId: currentId, work };
      return await work;
    },
    recoverWithoutPerson,
  };
}
