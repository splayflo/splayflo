import type { MeResponse } from "@splayflo/wire";
import type { ReadableAtom } from "nanostores";
import type {
  CapturedOfflineAdmissionProbe,
  EligibleOfflineAdmission,
} from "@/offline/types";
import type { createLocalSignIn } from "./createLocalSignIn";

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

/** The person `muse:person` records for this browser. */
export type StoredPerson = { id: string; email: string };

export type SessionState =
  /** `GET /api/me` on load has not answered yet. */
  | { kind: "checking" }
  /** `GET /api/me` on load got no answer, or an answer that is neither 200 nor 401. */
  | { kind: "unreachable" }
  | { kind: "access-denied" }
  | { kind: "local-only"; grant: EligibleOfflineAdmission }
  /** `GET /api/me` named this tab's person. */
  | { kind: "signed-in"; me: MeResponse }
  /**
   * Nobody is signed in. `error` is the `?error=` code Better Auth sent the
   * browser back with, on load only.
   */
  | { kind: "signed-out"; error: string | null }
  /**
   * `GET /api/me` names someone else. `stored` is the person `muse:person`
   * names on load, or the person this tab loaded with mid-session.
   */
  | { kind: "person-changed"; stored: StoredPerson; current: MeResponse };

/** What `GET /api/me` said. */
export type MeResult =
  | { kind: "signed-in"; me: MeResponse; fencedSignOut?: true }
  | { kind: "signed-out" }
  | { kind: "access-denied" }
  | { kind: "unreachable"; offlineAllowed: boolean; error: string }
  | { kind: "canceled" };

export type AuthAttempt = {
  readonly personId: string;
  readonly signal: AbortSignal;
};

export type ReleaseHandoffIdentity =
  | { kind: "verified"; isCurrent(): Promise<boolean> }
  | { kind: "unreachable" }
  | { kind: "invalidated" };

export type LocalAccount =
  | { kind: "authenticated"; person: StoredPerson }
  | {
      kind: "local-only";
      person: StoredPerson;
      grant: EligibleOfflineAdmission;
    };

export type LocalReaderAdmission = {
  person: StoredPerson;
  grant: EligibleOfflineAdmission;
  signal: AbortSignal;
};

/**
 * How a leave path ended: the page left, the page stays ("failed"), or the
 * path stopped because a canvas save failed ("unsaved"; D8).
 */
export type LeaveResult = "left" | "failed" | "unsaved";

/** `skipSave`: leave without the save wait; the person chose "Leave anyway". */
export type LeaveOptions = { skipSave?: boolean };

/** What the request adapters need from the session. */
export type SessionPort = {
  /** The id this tab loaded with, or null before `GET /api/me` named one. */
  tabPersonId(): string | null;
  /**
   * A request got a complete 401. Marks the session lost, and resolves once
   * `GET /api/me` names this tab's person again. Rejects when `signal`
   * aborts first. It has no deadline of its own.
   */
  waitForSignIn(
    signal: AbortSignal,
    attempt?: AuthAttempt | null
  ): Promise<void>;
  /**
   * A submit or a stream start failed with no reply. True when
   * `GET /api/me` answers 401, or 200 naming someone other than this tab's
   * person: the server refused the request and the browser saw a broken
   * connection.
   */
  probeLost(
    signal?: AbortSignal,
    attempt?: AuthAttempt | null
  ): Promise<boolean>;
  captureAuthAttempt?(): AuthAttempt | null;
  reportAuthLoss?(attempt: AuthAttempt): void;
};

export type MuseSession = SessionPort & {
  $state: ReadableAtom<SessionState>;
  $privateMasked: ReadableAtom<boolean>;
  $localAccount: ReadableAtom<LocalAccount | null>;
  $localReader: ReadableAtom<LocalReaderAdmission | null>;
  whenLocalAccount(): Promise<LocalAccount>;
  isCurrentLocalReader(reader: LocalReaderAdmission): Promise<boolean>;
  invalidateLocalReader(reader: LocalReaderAdmission): void;
  captureAuthAttempt(): AuthAttempt | null;
  confirmReleaseHandoff(
    attempt: AuthAttempt,
    signal: AbortSignal
  ): Promise<ReleaseHandoffIdentity>;
  adoptOfflineProofTransition(
    attempt: AuthAttempt,
    before: CapturedOfflineAdmissionProbe,
    after: CapturedOfflineAdmissionProbe
  ): Promise<boolean>;
  reportAuthLoss(attempt: AuthAttempt): void;
  postSignOutStarted(): void;
  postSignOutSettled(): void;
  /** The person this tab loaded with; set once, by the check on load. */
  $tabPerson: ReadableAtom<MeResponse | null>;
  /**
   * The person's id at the page's first `signed-in` (sync spec §12): the
   * synced storage's `person`. Never resolves on a page that loads signed
   * out or on "This browser was last used by …": every change of person
   * reloads the page. One promise for the page, the same on every call;
   * asking starts nothing (the gate's `start()` runs the check).
   */
  whenSignedIn(): Promise<string>;
  /**
   * Who is signed in once the check on load has answered (sync spec §12):
   * the person's id, null when signed out, and on "This browser was last
   * used by …" the person `GET /api/me` names (`current.id`). An unreachable
   * check answers nothing; the Retry that gets an answer does. The synced
   * storage's `signedIn`. One promise for the page, the same on every call;
   * asking starts nothing.
   */
  whenKnown(): Promise<string | null>;
  /**
   * Tells this browser's other tabs that this one signed out: `{ type:
   * "signed-out" }` on `muse:session`, and each tab that hears it reloads.
   * This tab hears nothing of its own; the sign-out reloads it. Posts on the
   * channel `start()` opened, so nothing before `start()` or after its
   * teardown.
   */
  postSignedOut(): void;
  /** Starts the session under a mounted gate; returns the teardown. */
  start(): () => void;
  /**
   * The check on load again: after "Can't reach the server", and on "This
   * browser was last used by …" once the page's recover forgot the person
   * the record named (`recoverWithoutPerson`).
   */
  retry(): Promise<void>;
  /** `GET /api/me` now, against this tab's person. */
  recheck(): Promise<void>;
  localSignIn?: ReturnType<typeof createLocalSignIn>;
  /** "Sign in with Google": "failed" when the page stays. */
  startSignIn(options?: LeaveOptions): Promise<LeaveResult>;
  /**
   * "Continue as" the person `GET /api/me` named: save, record, reload.
   * "failed" when the person-changed screen is no longer showing.
   */
  continueAsCurrent(options?: LeaveOptions): Promise<LeaveResult>;
};
