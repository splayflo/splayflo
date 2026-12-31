import { isRecord } from "@splayflo/flow";
import type { MeResponse } from "@splayflo/wire";
import { atom } from "nanostores";
import {
  type createOfflineAdmission,
  MUSE_OFFLINE_PROTOCOL,
  OFFLINE_ADMISSION_KEY,
} from "@/offline/createOfflineAdmission";
import type {
  CapturedOfflineAdmissionProbe,
  OfflineAdmissionProbe,
} from "@/offline/types";
import { PERSON_STORAGE_KEY, SAVE_WAIT_MS, SESSION_CHANNEL } from "./constants";
import { continueAs } from "./continueAs";
import { createLocalSignIn } from "./createLocalSignIn";
import { fetchMe } from "./fetchMe";
import { idleWithin } from "./idleWithin";
import { readStoredPerson } from "./readStoredPerson";
import { startSignIn } from "./startSignIn";
import type {
  AuthAttempt,
  FetchFn,
  LeaveOptions,
  LocalAccount,
  LocalReaderAdmission,
  MeResult,
  MuseSession,
  ReleaseHandoffIdentity,
  SessionState,
} from "./types";
import { writeStoredPerson } from "./writeStoredPerson";

export type SessionDeps = {
  fetchFn?: FetchFn;
  getStorage?: () => Storage;
  channelName?: string;
  createChannel?: (name: string) => BroadcastChannel | null;
  href?: () => string;
  assign?: (url: string) => void;
  reload?: () => void;
  reloadOnSignedOut?: () => void;
  idle: () => Promise<{ failed: boolean }>;
  admission?: ReturnType<typeof createOfflineAdmission>;
  allowLocalReader?: boolean;
  localAuth?: boolean;
  isOnline?: () => boolean;
};

type Revocation = "identity" | "signed-out";
type IdentityLoss = Extract<
  SessionState,
  { kind: "signed-out" | "access-denied" | "person-changed" }
>;

const REVOCATION_RETRY_MS = 1000;
const READER_RETRY_INITIAL_MS = 1000;
const READER_RETRY_MAX_MS = 30_000;

function openChannel(name: string): BroadcastChannel | null {
  return typeof BroadcastChannel === "undefined"
    ? null
    : new BroadcastChannel(name);
}

function stoppedError(): DOMException {
  return new DOMException("Stopped while waiting for sign-in", "AbortError");
}

/** One page selects one account. Only a verified live attempt authorizes requests. */
export function createSession(deps: SessionDeps): MuseSession {
  const fetchFn: FetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init));
  const getStorage = deps.getStorage ?? (() => window.localStorage);
  const channelName = deps.channelName ?? SESSION_CHANNEL;
  const createChannel = deps.createChannel ?? openChannel;
  const href = deps.href ?? (() => window.location.href);
  const assign = deps.assign ?? ((url: string) => window.location.assign(url));
  const reload = deps.reload ?? (() => window.location.reload());
  const reloadOnSignedOut = deps.reloadOnSignedOut ?? reload;
  const idle = () => idleWithin(deps.idle, SAVE_WAIT_MS);
  const { admission } = deps;
  const isOnline = deps.isOnline ?? (() => navigator.onLine !== false);

  const $state = atom<SessionState>({ kind: "checking" });
  const $tabPerson = atom<MeResponse | null>(null);
  const $localAccount = atom<LocalAccount | null>(null);
  const $localReader = atom<LocalReaderAdmission | null>(null);
  const $privateMasked = atom(true);
  const $authentication = atom<AuthAttempt | null>(null);
  let liveController: AbortController | null = null;
  let readerController: AbortController | null = null;
  let acceptedProbe: OfflineAdmissionProbe | undefined;
  let loadCheck: Promise<void> | null = null;
  let recheckInFlight: Promise<void> | null = null;
  let recheckAgain = false;
  let checkController: AbortController | null = null;
  let channel: BroadcastChannel | null = null;
  let hidden = false;
  let readerReloadStarted = false;
  let readerRetryDelay = READER_RETRY_INITIAL_MS;
  let readerRetryTimer: ReturnType<typeof setTimeout> | undefined;
  let ownSignOut = false;
  let peerLossAnnounced = false;
  let revocationReason: Revocation | null = null;
  let revocationWork: Promise<boolean> | null = null;
  let revokeTimer: ReturnType<typeof setTimeout> | undefined;
  let mounts = 0;

  let answerKnown: (personId: string | null) => void = () => undefined;
  const known = new Promise<string | null>((resolve) => {
    answerKnown = resolve;
  });
  let answerSignedIn: (personId: string) => void = () => undefined;
  const signedIn = new Promise<string>((resolve) => {
    answerSignedIn = resolve;
  });
  let answerLocalAccount: (account: LocalAccount) => void = () => undefined;
  const localAccount = new Promise<LocalAccount>((resolve) => {
    answerLocalAccount = resolve;
  });

  function selectLocal(account: LocalAccount) {
    if ($localAccount.get() === null) {
      $localAccount.set(account);
      answerLocalAccount(account);
    }
  }

  const captureAuthAttempt = () => $authentication.get();
  const tabPersonId = () => $tabPerson.get()?.id ?? null;

  const localSignIn = deps.localAuth
    ? createLocalSignIn({ fetchFn, href, assign, reload, idle, tabPersonId })
    : undefined;

  async function adoptOfflineProofTransition(
    attempt: AuthAttempt,
    before: CapturedOfflineAdmissionProbe,
    after: CapturedOfflineAdmissionProbe
  ): Promise<boolean> {
    const accepted = acceptedProbe;
    const ownsAttempt = () =>
      !(
        hidden ||
        ownSignOut ||
        $privateMasked.get() ||
        attempt.signal.aborted
      ) && captureAuthAttempt() === attempt;
    if (
      accepted?.kind !== "captured" ||
      accepted.marker !== before.marker ||
      accepted.revision !== before.revision ||
      accepted.lossEpoch !== before.lossEpoch ||
      after.lossEpoch !== before.lossEpoch ||
      !ownsAttempt()
    ) {
      return false;
    }
    if (
      !(await admission?.isCurrentProbe(after)) ||
      acceptedProbe !== accepted ||
      !ownsAttempt()
    ) {
      return false;
    }
    acceptedProbe = after;
    return true;
  }

  function closeAuthentication() {
    const controller = liveController;
    liveController = null;
    $authentication.set(null);
    controller?.abort();
  }

  function mask() {
    clearTimeout(readerRetryTimer);
    readerRetryDelay = READER_RETRY_INITIAL_MS;
    $privateMasked.set(true);
    const reader = readerController;
    readerController = null;
    $localReader.set(null);
    reader?.abort();
  }

  async function isCurrentLocalReader(reader: LocalReaderAdmission) {
    if (reader.signal.aborted || $localReader.get() !== reader) {
      return false;
    }
    const stored = readStoredPerson(getStorage);
    if (stored?.id !== reader.person.id) {
      return false;
    }
    const checked = await admission?.readEligible(
      MUSE_OFFLINE_PROTOCOL,
      stored.id
    );
    return (
      !reader.signal.aborted &&
      $localReader.get() === reader &&
      checked?.revision === reader.grant.revision &&
      checked.state.markerToken === reader.grant.state.markerToken
    );
  }

  function invalidateLocalReader(reader: LocalReaderAdmission) {
    if ($localReader.get() !== reader) {
      return;
    }
    mask();
    checkController?.abort();
    if ($state.get().kind === "local-only") {
      $state.set({ kind: "unreachable" });
    }
  }

  function retryRevocation(): Promise<boolean> {
    if (admission === undefined || revocationReason === null) {
      return Promise.resolve(true);
    }
    if (revocationWork !== null) {
      return revocationWork;
    }
    const reason = revocationReason;
    revocationWork = admission
      .invalidate({ reason })
      .then((result) => {
        const safe = result.markerRemoved || result.recordBlocked;
        if (safe && revocationReason === reason) {
          revocationReason = null;
        }
        clearTimeout(revokeTimer);
        if (revocationReason !== null && mounts > 0) {
          revokeTimer = setTimeout(() => {
            retryRevocation();
          }, REVOCATION_RETRY_MS);
        }
        return safe;
      })
      .finally(() => {
        revocationWork = null;
      });
    return revocationWork;
  }

  function lose(
    state: SessionState,
    reason: Revocation = "identity",
    announce = true
  ): Promise<boolean> {
    mask();
    closeAuthentication();
    $state.set(state);
    if (admission !== undefined) {
      // Peers stop painting before either durable write can finish.
      if (announce && !peerLossAnnounced) {
        channel?.postMessage({ type: "identity-lost" });
      }
      peerLossAnnounced = true;
      if (reason === "signed-out" || revocationReason === null) {
        revocationReason = reason;
      }
    }
    return retryRevocation();
  }

  function reportAuthLoss(attempt: AuthAttempt): void {
    if (attempt !== captureAuthAttempt()) {
      return;
    }
    checkController?.abort();
    lose({ kind: "signed-out", error: null });
    recheck();
  }

  async function readCheckProof(
    signal: AbortSignal
  ): Promise<OfflineAdmissionProbe | undefined> {
    if (admission === undefined) {
      return;
    }
    let proof = await admission.captureProbe();
    if (proof.kind !== "unsettled" || signal.aborted || !isOnline()) {
      return proof;
    }

    mask();
    closeAuthentication();
    const recovery = await admission.recoverSignOut(async (operation) => {
      const answer = await fetchMe({ fetchFn, signal });
      if (signal.aborted) {
        return;
      }
      if (answer.kind === "signed-out") {
        await operation.settle("confirmed");
      } else if (answer.kind === "signed-in") {
        await operation.settle(
          operation.mayHaveDispatched ? "uncertain" : "canceled"
        );
      }
    });
    if (recovery.kind === "complete" || recovery.kind === "no-operation") {
      // The recovery answer came from inside the operation. It cannot authorize
      // a session or an enrollment after its settlement.
      proof = await admission.captureProbe();
    }
    return proof;
  }

  async function currentProof(
    proof: OfflineAdmissionProbe | undefined
  ): Promise<boolean> {
    if (proof === undefined) {
      return true;
    }
    if (proof.kind === "captured") {
      return (await admission?.isCurrentProbe(proof)) === true;
    }
    if (proof.kind === "unavailable") {
      // Normal online use still works when a browser blocks offline storage.
      // If it becomes readable while the request is out, get a fresh proof.
      return (await admission?.captureProbe())?.kind === "unavailable";
    }
    return false;
  }

  async function applyOutage(
    result: Extract<MeResult, { kind: "unreachable" }>,
    proof: OfflineAdmissionProbe | undefined,
    signal: AbortSignal
  ) {
    const selected = $localAccount.get();
    if (result.offlineAllowed && captureAuthAttempt() !== null) {
      if (!$privateMasked.get() || (await currentProof(acceptedProbe))) {
        if (!(signal.aborted || hidden)) {
          $privateMasked.set(false);
        }
        return;
      }
      closeAuthentication();
    }
    if (
      result.offlineAllowed &&
      deps.allowLocalReader &&
      !peerLossAnnounced &&
      admission !== undefined &&
      proof?.kind === "captured" &&
      $tabPerson.get() === null &&
      selected?.kind !== "authenticated"
    ) {
      const person = selected?.person ?? readStoredPerson(getStorage);
      if (person !== null) {
        const grant = await admission.readEligible(
          MUSE_OFFLINE_PROTOCOL,
          person.id
        );
        if (signal.aborted || hidden) {
          return;
        }
        if (
          grant !== null &&
          grant.revision === proof.revision &&
          (selected === null || selected.grant.revision === grant.revision)
        ) {
          selectLocal({ kind: "local-only", person, grant });
          if ($localReader.get() === null) {
            readerController = new AbortController();
            $localReader.set({
              person,
              grant,
              signal: readerController.signal,
            });
          }
          $state.set({ kind: "local-only", grant });
          $privateMasked.set(false);
          return;
        }
      }
    }
    if (signal.aborted) {
      return;
    }
    const state = $state.get();
    if (
      result.offlineAllowed &&
      (state.kind === "signed-out" ||
        state.kind === "person-changed" ||
        state.kind === "access-denied")
    ) {
      return;
    }
    mask();
    closeAuthentication();
    $state.set({ kind: "unreachable" });
  }

  function observedIdentityLoss(result: MeResult): IdentityLoss | null {
    if (result.kind === "signed-out") {
      const error =
        $tabPerson.get() === null
          ? new URL(href()).searchParams.get("error")
          : null;
      return { kind: "signed-out", error };
    }
    if (result.kind === "access-denied") {
      return result;
    }
    if (result.kind === "signed-in") {
      const stored =
        $localAccount.get()?.person ?? readStoredPerson(getStorage);
      if (stored !== null && stored.id !== result.me.id) {
        return { kind: "person-changed", stored, current: result.me };
      }
    }
    return null;
  }

  function applyIdentityLoss(loss: IdentityLoss, authoritative: boolean) {
    // A stale result can revoke the previous account. Only a current result
    // can authorize recovery or offer actions for the newly named person.
    if (!authoritative && loss.kind === "person-changed") {
      return lose({ kind: "unreachable" });
    }
    if (loss.kind === "signed-out") {
      if (!authoritative) {
        return lose({ kind: "signed-out", error: null });
      }
      const revoked = lose(loss, "signed-out");
      answerKnown(null);
      return revoked;
    }
    const revoked = lose(loss);
    if (loss.kind === "person-changed") {
      answerKnown(loss.current.id);
    }
    return revoked;
  }

  function applySignedIn(
    me: MeResponse,
    proof: OfflineAdmissionProbe | undefined
  ) {
    const selected = $localAccount.get();
    if (localSignIn?.finish()) {
      // A verified agent connection goes to consent before any canvas opens.
      return;
    }
    if (selected?.kind === "local-only") {
      readerReloadStarted = true;
      mask();
      // Aborting the reader closes its database and releases the hold before
      // the new document runs its own identity check and account recovery.
      reload();
      return;
    }

    const wasAuthenticated = captureAuthAttempt() !== null;
    if (!wasAuthenticated) {
      liveController = new AbortController();
      $authentication.set({ personId: me.id, signal: liveController.signal });
    }
    acceptedProbe = proof;
    peerLossAnnounced = false;
    const person = { id: me.id, email: me.email };
    writeStoredPerson(person, getStorage);
    selectLocal({ kind: "authenticated", person });
    $tabPerson.set($tabPerson.get() ?? me);
    $state.set({ kind: "signed-in", me });
    $privateMasked.set(false);
    answerKnown(me.id);
    answerSignedIn(me.id);
    if (!wasAuthenticated) {
      channel?.postMessage({ type: "signed-in" });
    }
  }

  async function runRecheck(): Promise<void> {
    if (hidden || ownSignOut) {
      return;
    }
    const check = new AbortController();
    checkController = check;
    try {
      if (!(await retryRevocation()) || check.signal.aborted) {
        return;
      }
      const proof = await readCheckProof(check.signal);
      if (check.signal.aborted) {
        return;
      }
      if (proof?.kind === "unsettled") {
        $state.set({ kind: "unreachable" });
        return;
      }
      const result: MeResult = isOnline()
        ? await fetchMe({ fetchFn, signal: check.signal })
        : {
            kind: "unreachable",
            offlineAllowed: true,
            error: "Device is offline",
          };
      if (check.signal.aborted || result.kind === "canceled") {
        return;
      }
      const loss = observedIdentityLoss(result);
      if (loss !== null) {
        mask();
        closeAuthentication();
      }
      const current = !recheckAgain && (await currentProof(proof));
      const superseded = check.signal.aborted || recheckAgain;
      if (loss !== null) {
        const authoritative = current && !superseded;
        await applyIdentityLoss(loss, authoritative);
        if (!(authoritative || check.signal.aborted)) {
          recheck();
        }
        return;
      }
      if (superseded) {
        return;
      }
      if (!current) {
        mask();
        closeAuthentication();
        $state.set({ kind: "unreachable" });
        return;
      }
      if (result.kind === "unreachable") {
        await applyOutage(result, proof, check.signal);
      } else if (result.kind === "signed-in") {
        applySignedIn(result.me, proof);
      }
    } finally {
      if (checkController === check) {
        checkController = null;
      }
    }
  }

  function canRetryReader(): boolean {
    return (
      mounts > 0 &&
      !(hidden || ownSignOut || readerReloadStarted) &&
      document.visibilityState !== "hidden" &&
      $localReader.get() !== null &&
      isOnline()
    );
  }

  function scheduleReaderRetry() {
    if (!canRetryReader()) {
      return;
    }
    readerRetryTimer = setTimeout(() => {
      if (canRetryReader()) {
        recheck(false);
      }
    }, readerRetryDelay);
    readerRetryDelay = Math.min(readerRetryDelay * 2, READER_RETRY_MAX_MS);
  }

  function recheck(supersede = true): Promise<void> {
    if (readerReloadStarted) {
      return recheckInFlight ?? Promise.resolve();
    }
    if (recheckInFlight !== null) {
      // Passive wake events share the current reader probe. A peer's account
      // transition or a wake after cancellation needs a fresh check.
      if (supersede || checkController?.signal.aborted) {
        recheckAgain = true;
      }
      return recheckInFlight;
    }
    clearTimeout(readerRetryTimer);
    recheckInFlight = (async () => {
      do {
        recheckAgain = false;
        await runRecheck();
      } while (recheckAgain);
    })().finally(() => {
      recheckInFlight = null;
      scheduleReaderRetry();
    });
    return recheckInFlight;
  }

  function waitForSignIn(
    signal: AbortSignal,
    attempt = captureAuthAttempt()
  ): Promise<void> {
    if (signal.aborted) {
      return Promise.reject(stoppedError());
    }
    if (attempt !== null) {
      reportAuthLoss(attempt);
    }
    if (captureAuthAttempt() !== null) {
      return Promise.resolve();
    }
    if (recheckInFlight === null) {
      recheck();
    }
    return new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        unbind();
        reject(stoppedError());
      };
      const unbind = $authentication.listen((verified) => {
        if (verified !== null) {
          unbind();
          signal.removeEventListener("abort", onAbort);
          resolve();
        }
      });
      signal.addEventListener("abort", onAbort, { once: true });
    });
  }

  async function probeLost(
    signal?: AbortSignal,
    attempt = captureAuthAttempt()
  ): Promise<boolean> {
    if (
      attempt === null ||
      signal?.aborted ||
      attempt !== captureAuthAttempt()
    ) {
      return false;
    }
    const proof =
      admission === undefined ? undefined : await admission.captureProbe();
    if (proof?.kind === "unsettled" || !isOnline()) {
      return false;
    }
    const result = await fetchMe({
      fetchFn,
      signal:
        signal === undefined
          ? attempt.signal
          : AbortSignal.any([signal, attempt.signal]),
    });
    const loss = observedIdentityLoss(result);
    if (loss === null) {
      return false;
    }
    const current = await currentProof(proof);
    if (signal?.aborted || attempt !== captureAuthAttempt()) {
      return false;
    }
    checkController?.abort();
    await applyIdentityLoss(loss, current);
    if (!current) {
      recheck();
    }
    return true;
  }

  async function confirmReleaseHandoff(
    attempt: AuthAttempt,
    signal: AbortSignal
  ): Promise<ReleaseHandoffIdentity> {
    const ownsAttempt = () =>
      !(
        signal.aborted ||
        attempt.signal.aborted ||
        hidden ||
        ownSignOut ||
        $privateMasked.get()
      ) &&
      captureAuthAttempt() === attempt &&
      $tabPerson.get()?.id === attempt.personId;
    if (!ownsAttempt()) {
      return { kind: "invalidated" };
    }
    if (!isOnline()) {
      return { kind: "unreachable" };
    }
    const proof = await admission?.captureProbe();
    if (!ownsAttempt() || proof?.kind === "unsettled") {
      return { kind: "invalidated" };
    }
    const isCurrent = async () =>
      ownsAttempt() && (await currentProof(proof)) && ownsAttempt();
    const result = await fetchMe({
      fetchFn,
      signal: AbortSignal.any([signal, attempt.signal]),
    });
    if (!ownsAttempt() || result.kind === "canceled") {
      return { kind: "invalidated" };
    }
    const loss = observedIdentityLoss(result);
    const current = await isCurrent();
    if (!ownsAttempt()) {
      return { kind: "invalidated" };
    }
    if (loss !== null) {
      checkController?.abort();
      const revoked = applyIdentityLoss(loss, current);
      if (!current) {
        recheck();
      }
      await revoked;
      return { kind: "invalidated" };
    }
    if (!current) {
      return { kind: "invalidated" };
    }
    if (result.kind === "unreachable") {
      return { kind: "unreachable" };
    }
    return result.kind === "signed-in" && result.me.id === attempt.personId
      ? { kind: "verified", isCurrent }
      : { kind: "invalidated" };
  }

  function wake(supersede = false): void {
    if (
      !(hidden || ownSignOut) &&
      ($localAccount.get() !== null ||
        revocationReason !== null ||
        peerLossAnnounced) &&
      ($state.get().kind !== "signed-in" || $privateMasked.get())
    ) {
      recheck(supersede || $localAccount.get()?.kind !== "local-only");
    }
  }

  function start(): () => void {
    mounts += 1;
    const ownChannel = createChannel(channelName);
    channel = ownChannel;
    const onHide = () => {
      hidden = true;
      mask();
      checkController?.abort();
    };
    const onShow = () => {
      if (document.visibilityState === "hidden") {
        return;
      }
      const wasHidden = hidden;
      hidden = false;
      if (wasHidden && $state.get().kind === "checking") {
        recheck();
      } else {
        wake(wasHidden);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        onHide();
      } else {
        onShow();
      }
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        onShow();
      }
    };
    const onFocus = () => wake();
    const onOnline = () => {
      if ($localAccount.get()?.kind === "local-only") {
        readerRetryDelay = READER_RETRY_INITIAL_MS;
        wake();
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (
        $localReader.get() !== null &&
        (event.key === null ||
          event.key === OFFLINE_ADMISSION_KEY ||
          event.key === PERSON_STORAGE_KEY)
      ) {
        mask();
        checkController?.abort();
        wake();
      }
    };
    const onMessage = (event: MessageEvent) => {
      if (!isRecord(event.data)) {
        return;
      }
      const { type } = event.data;
      if (type === "signed-in") {
        wake(true);
      } else if (type === "identity-lost") {
        checkController?.abort();
        lose({ kind: "signed-out", error: null }, "identity", false);
        wake();
      } else if (type === "signing-out" || type === "signed-out") {
        mask();
        closeAuthentication();
        checkController?.abort();
        peerLossAnnounced = true;
        if (type === "signed-out" && !readerReloadStarted) {
          reloadOnSignedOut();
        }
      } else if (type === "sign-out-settled") {
        wake(true);
      }
    };
    if (localSignIn) {
      window.addEventListener("hashchange", localSignIn.readFragment);
    }
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibility);
    ownChannel?.addEventListener("message", onMessage);
    if (loadCheck === null) {
      hidden = document.visibilityState === "hidden";
      loadCheck = recheck();
    }
    return () => {
      mounts -= 1;
      if (localSignIn) {
        window.removeEventListener("hashchange", localSignIn.readFragment);
      }
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibility);
      ownChannel?.removeEventListener("message", onMessage);
      ownChannel?.close();
      if (channel === ownChannel) {
        channel = null;
      }
      if (mounts === 0) {
        clearTimeout(revokeTimer);
        clearTimeout(readerRetryTimer);
      }
    };
  }

  return {
    $state,
    $privateMasked,
    $tabPerson,
    $localAccount,
    $localReader,
    tabPersonId,
    captureAuthAttempt,
    confirmReleaseHandoff,
    adoptOfflineProofTransition,
    reportAuthLoss,
    waitForSignIn,
    probeLost,
    whenLocalAccount: () => localAccount,
    isCurrentLocalReader,
    invalidateLocalReader,
    whenSignedIn: () => signedIn,
    whenKnown: () => known,
    postSignOutStarted() {
      ownSignOut = true;
      mask();
      checkController?.abort();
      channel?.postMessage({ type: "signing-out" });
    },
    postSignOutSettled() {
      ownSignOut = false;
      channel?.postMessage({ type: "sign-out-settled" });
      if (
        $localAccount.get() === null &&
        $state.get().kind === "person-changed"
      ) {
        // Keep the mismatch card mounted while its sign-out handler reports its result.
        return;
      }
      recheck();
    },
    postSignedOut() {
      ownSignOut = false;
      mask();
      closeAuthentication();
      checkController?.abort();
      channel?.postMessage({ type: "signed-out" });
    },
    start,
    retry: () => recheck($localAccount.get()?.kind !== "local-only"),
    recheck,
    localSignIn,
    startSignIn: (options?: LeaveOptions) =>
      startSignIn({
        fetchFn,
        personId: tabPersonId(),
        href: href(),
        idle,
        skipSave: options?.skipSave === true,
        assign,
      }),
    async continueAsCurrent(options?: LeaveOptions) {
      const state = $state.get();
      if (state.kind !== "person-changed" || !(await retryRevocation())) {
        return "failed";
      }
      return await continueAs({
        person: { id: state.current.id, email: state.current.email },
        getStorage,
        idle,
        skipSave: options?.skipSave === true,
        reload: () => {
          if (!localSignIn?.finish()) {
            reload();
          }
        },
      });
    },
  };
}
