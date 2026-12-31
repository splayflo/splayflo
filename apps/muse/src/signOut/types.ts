import type {
  AccountHandle,
  CollectGarbageOptions,
  GarbageResult,
  PendingCount,
  SyncedFlowStorage,
} from "@splayflo/flow";
import type { ReadableAtom } from "nanostores";
import type { createOfflineAdmission } from "@/offline/createOfflineAdmission";
import type {
  FetchFn,
  LeaveOptions,
  LeaveResult,
  MuseSession,
} from "@/session/types";

/** The account's part in this tab's sign-out (sync spec §12, "Sign-out"). */
export type SignOutAccount = Pick<
  AccountHandle,
  | "beginSignOut"
  | "clearSignOut"
  | "cancelSignOut"
  | "pending"
  | "forget"
  | "authorizeSignOut"
  | "completeSignOut"
>;

/** What step 3's check found: `account.pending()`'s answer. */
export type SignOutFound = PendingCount & { checked: boolean };

/**
 * How this tab's sign-out ended. `left`: it signed out and the page
 * reloads. Every other end stopped it before step 5 and canceled it:
 * `busy` (`SignOutBusyError`, step 1), `unsaved` (step 2's `idle()`),
 * `stayed` (the person did not go on past step 3's stop), `failed` (step 4's
 * request, or another failure before step 5).
 */
export type SignOutEnd = "left" | "busy" | "unsaved" | "stayed" | "failed";

/** `cancelFailed`: the cancel itself rejected, so the sign-out may finish at a later page load. */
export type SignOutOutcome = { end: SignOutEnd; cancelFailed: boolean };

export type AccountSignOutDeps = {
  account: SignOutAccount;
  /** The storage's `media.collectGarbage`: step 5's forced pass. */
  collectGarbage: (options: CollectGarbageOptions) => Promise<GarbageResult>;
  /** Whose database step 5 deletes: this tab's person. */
  personId: string;
  /** Step 2's wait for the canvas saves, bounded. */
  idle: () => Promise<{ failed: boolean }>;
  /** "Leave anyway": a failed save does not stop step 2. */
  skipSave: boolean;
  /** Step 3's stop: answers whether the person signs out anyway. */
  confirm: (found: SignOutFound) => Promise<boolean>;
  /** Step 4, `POST /api/auth/sign-out`: true when the server signed out. */
  request: () => Promise<boolean>;
  /** After step 5: removes `muse:person` when it names this person (`clearStoredPerson`). */
  clearStoredPerson: (personId: string) => void;
  /** Step 6: tells this browser's other tabs (`signed-out` on `muse:session`). */
  signedOut: () => void;
  reload: () => void;
};

/**
 * How the "This browser was last used by …" sign-out ended: a
 * `LeaveResult`, or `unlisted`: signed out with the server, but the
 * person's database could not be judged (`forget` rejected), so nothing was
 * deleted and the page stays to say so.
 */
export type CurrentSignOutResult = LeaveResult | "unlisted";

export type CurrentSignOutDeps = {
  authorize?: () => Promise<"authorized" | "kept" | "legacy">;
  complete?: () => Promise<"forgotten" | "kept">;
  /** `account.forget(current.id, { onlyIfClean: true })`. */
  forget: () => Promise<"forgotten" | "kept">;
  idle: () => Promise<{ failed: boolean }>;
  skipSave: boolean;
  request: () => Promise<boolean>;
  signedOut: () => void;
  reload: () => void;
};

/**
 * This tab's own sign-out, for the gate's "Signing out…" screen: none,
 * under way, or stopped at step 3, waiting for the person's answer.
 */
export type SignOutState =
  | { kind: "idle" }
  | { kind: "signing-out" }
  | { kind: "stopped"; found: SignOutFound };

/** This tab's sign-outs (sync spec §12): one per page. */
export type MuseSignOut = {
  $state: ReadableAtom<SignOutState>;
  /** True while another tab's sign-out parks this one: the storage's `account.$signingOut`. */
  readonly $signingOut: ReadableAtom<boolean>;
  /**
   * The account's sign-out, §12's six steps. Answers null, doing nothing,
   * while one runs in this tab, while another tab's parks this one, and for
   * no person or the development identity, which has no sign-out.
   */
  start: (options?: LeaveOptions) => Promise<SignOutOutcome | null>;
  /** The person's answer to step 3's stop: true signs out anyway. */
  answer: (goOn: boolean) => void;
  /**
   * The "This browser was last used by …" sign-out of the person `GET /api/me`
   * names; it waits for `recoverWithoutPerson` first.
   */
  signOutCurrent: (
    currentId: string,
    options?: LeaveOptions
  ) => Promise<CurrentSignOutResult>;
  /**
   * `account.recover(whenKnown())` on a page whose person never resolves
   * (signed out, or "This browser was last used by …"): its storage never
   * starts, so the storage's own `recover` never runs there (sync spec
   * §12). It removes `muse:person` when it names a person that recover
   * forgot (`clearStoredPerson`; row 15), and on "This browser was last
   * used by …" about that person asks the check again (`retry`), so the
   * page loads signed in. Once per page, every call answering the same
   * promise; on a page that loads signed in it does nothing, since that
   * page's storage runs its own. It never rejects (a failure is logged).
   */
  recoverWithoutPerson: () => Promise<void>;
};

export type MuseSignOutDeps = {
  /** Read only when called. */
  storage: () => Pick<SyncedFlowStorage, "account" | "media" | "idle">;
  /** Read only when called. */
  session: () => Pick<
    MuseSession,
    "$tabPerson" | "$state" | "postSignedOut" | "whenKnown" | "retry"
  > &
    Partial<Pick<MuseSession, "postSignOutStarted" | "postSignOutSettled">>;
  admission: () => Pick<
    ReturnType<typeof createOfflineAdmission>,
    "withSignOut"
  >;
  fetchFn?: FetchFn;
  reload?: () => void;
};
