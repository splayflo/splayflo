import { atom, type ReadableAtom, type WritableAtom } from "nanostores";
import type { FlowCanvasSnapshot } from "@/canvases/types";
import { CANVAS_LOCK_PREFIX } from "@/storage/constants";
import {
  CanvasDeletedError,
  CanvasLeaseReleasedError,
  HistoryUnreadableError,
  NotCanvasWriterError,
} from "@/storage/errors";
import { createLocalHistories } from "@/storage/local/histories/createLocalHistories";
import type {
  CanvasHistories,
  CanvasLease,
  CanvasSaveOptions,
  FlushHandle,
  LeaseDocument,
  LeaseStatus,
  LockInfoLike,
  LockManagerLike,
  LockModeLike,
  RecordQueue,
  SaveStatus,
} from "@/storage/types";

/** What a lease's histories are built from: the session's owner check and the lease's life. */
export type LeaseHistoriesInput = {
  canvasId: string;
  queue: RecordQueue;
  assertOwner: () => Promise<void>;
  isLive: () => boolean;
  now: () => number;
};

/**
 * The live documents a kind that edits a document hands its leases (sync
 * spec §7, "The lease"; the synced kind's). Absent in the local kind.
 */
export type CanvasSessionDocuments = {
  /**
   * The canvas's live document as `load` left it, with the `loaded` of the
   * load the lease's `fingerprint` names, taken by a new lease, which keeps
   * it open until the session closes. Null when there is none, or a
   * destroyed one: its session closed since `load`, and the lease is stale at
   * once (the route reloads); null too when the copy of the load
   * `fingerprint` names has closed and the one kept is another load's. A copy
   * destroyed later, while a lease holds it, turns that lease stale then. The
   * fingerprint picks the snapshot only; the owner check never compares it
   * here.
   */
  take: (canvasId: string, fingerprint: string) => LeaseDocument | null;
  /**
   * Runs once the lock is held and the list check passed, before the lease
   * turns owner: the synced kind applies every committed row the live copies
   * lack. A rejection leaves the lease stale.
   */
  beforeOwner: (canvasId: string) => Promise<void>;
  /**
   * The session has closed (its record queue idle, its lock not yet
   * released): the document its leases took, or null when none took one (a
   * lease stale at once), whose history copies may still be open. The
   * synced kind can keep the ownership lock until queued row writes settle.
   */
  closed: (
    canvasId: string,
    document: LeaseDocument | null
  ) => void | Promise<void>;
};

export type CanvasSessionsOptions = {
  /** `navigator.locks`, a fake, or null where the browser has no Web Locks. */
  locks: LockManagerLike | null;
  /** The history record queue, shared by every session of this tab. */
  queue: RecordQueue;
  /** Whether the canvas is in the list now. Only a listed canvas gets an owner. */
  isListed: (id: string) => Promise<boolean>;
  /**
   * The fingerprint of the snapshot stored for the canvas now
   * (`ABSENT_FINGERPRINT` when none is). A lease becomes owner only when it
   * equals the fingerprint the lease was taken with. Null: the owner check
   * never compares fingerprints (the synced kind, whose document merges
   * whatever another tab stored, sync spec §7).
   */
  storedFingerprint: ((id: string) => Promise<string>) | null;
  /**
   * Writes the snapshot, then its meta key. Resolves once they are written
   * and rejects when the snapshot write is refused; that save reads
   * "failed", unless it rejects with `CanvasDeletedError` (the synced kind's
   * deleted canvas, sync spec §7), which is not a failure. The local kind
   * writes synchronously inside the call, so an owner's write has started
   * before `save` returns. `options` are the save's own (sync spec §10: a
   * heartbeat's save), passed as given; the local kind ignores them.
   */
  saveSnapshot: (
    id: string,
    snapshot: FlowCanvasSnapshot,
    options?: CanvasSaveOptions
  ) => Promise<void>;
  /** Stamps the empty history a hydrate publishes for a node with none stored. */
  now: () => number;
  /** The canvas's Web Lock; `flow:canvas:<id>` (`CANVAS_LOCK_PREFIX`) when absent. */
  lockName?: (id: string) => string;
  /** Verified synced sessions share the same ownership lock legacy sessions take exclusively. */
  allowsConcurrentWriters?: () => boolean;
  isReadOnly?: () => boolean;
  /** Builds each lease's histories; the local kind's (`createLocalHistories`) when absent. */
  histories?: (input: LeaseHistoriesInput) => CanvasHistories;
  /** A kind that edits a live document; absent: `document` null and `repairsAtOpen` true. */
  documents?: CanvasSessionDocuments;
};

export type CanvasSessions = {
  lease: (id: string, fingerprint: string) => CanvasLease;
  whenClosed: (id: string) => Promise<void>;
  /** The editor has released its lease and can no longer enqueue work. */
  whenEditorClosed: (id: string) => Promise<void>;
  setEditingMode: (
    mode: "bridge" | "recovery" | "server",
    flush: () => void
  ) => void;
  whenEditingModeSettled: (id: string) => Promise<void>;
  sessionStatus: (id: string) => ReadableAtom<LeaseStatus | "none">;
  openElsewhere: (id: string) => Promise<boolean>;
  saveStatus: (id: string) => ReadableAtom<SaveStatus>;
  /**
   * The kind has stored the canvas's newest save, late: a save that failed
   * is stored once its batch is retried and commits (the synced kind, sync
   * spec §6 and §7, "the save succeeding late"). The canvas's save failure
   * ends, so its save status and `idle()` read no failure. The local kind
   * never calls it: its failed write is never retried.
   */
  saveLanded: (id: string) => void;
  idle: () => Promise<{ failed: boolean }>;
  /**
   * Whether this tab writes the canvas's documents: its session holds the
   * lock and a lease is owner, or, with no lease left or only leases still
   * opening, one was; until the close has waited for the record queue, so a
   * write asked while owner lands after a release, and after a remount
   * whose new lease is still opening.
   */
  isOwner: (id: string) => boolean;
  /** Whether the canvas has a session in this tab, open or closing. */
  isOpen: (id: string) => boolean;
  /** The canvases with a session in this tab, open or closing. */
  openIds: () => string[];
};

type FlushEntry = { flush: () => void; pending: boolean };

type LeaseState = {
  status: WritableAtom<LeaseStatus>;
  /** The fingerprint of the snapshot the editor mounted with. */
  fingerprint: string;
  released: boolean;
  /** Woken on every status change and on release. */
  waiters: Set<() => void>;
  flushes: Set<FlushEntry>;
  /** What `documents.take` answered for it; null in the local kind. */
  document: LeaseDocument | null;
};

type Session = {
  id: string;
  /** Live leases, oldest first. */
  leases: Set<LeaseState>;
  /** "held" also covers platforms without a manager and the legacy request fallback. */
  lock: "unanswered" | "held" | "waiting";
  /** "closing": no lease left, the lock not yet released, so a lease revives it. */
  phase: "open" | "closing" | "closed";
  /** Bumped by every close and every revival; a close that sees it move stops. */
  closeAttempt: number;
  /**
   * A lease of the session has been owner: `isOwner`'s answer while no lease
   * is owner and every lease left is still opening (none left, or a remount);
   * beside a stale lease and no owner, `isOwner` is false.
   */
  ownerSeen: boolean;
  parked: boolean;
  concurrent: boolean;
  changingMode: boolean;
  /** The document its leases took, handed to `documents.closed` when it closes. */
  document: LeaseDocument | null;
  /** Settles the held lock's callback promise, which releases the lock. */
  releaseLock: () => void;
  /** Aborts the request waiting in line. */
  abort: AbortController;
  /** Settles once every lock request this session made has settled. */
  requestsSettled: Promise<void>;
  /** Resolves once the session is closed and its requests have settled. */
  closed: Promise<void>;
  resolveClosed: () => void;
  editorClosed: Promise<void>;
  resolveEditorClosed: () => void;
};

/**
 * One session per open canvas in this tab: its write permission, its leases
 * and their statuses. Each editor mount takes its own lease; a released lease is dead
 * for good, even when a later lease reopens the session.
 */
export function createCanvasSessions({
  locks,
  queue,
  isListed,
  storedFingerprint,
  saveSnapshot,
  now,
  lockName = (id) => `${CANVAS_LOCK_PREFIX}${id}`,
  allowsConcurrentWriters,
  isReadOnly,
  histories = createLocalHistories,
  documents,
}: CanvasSessionsOptions): CanvasSessions {
  const sessions = new Map<string, Session>();
  const modeClosures = new Map<string, Promise<void>>();
  /** Closed sessions whose lock request has not settled yet. */
  const settling = new Map<string, Promise<void>>();
  const sessionStatusAtoms = new Map<
    string,
    WritableAtom<LeaseStatus | "none">
  >();
  const saveStatusAtoms = new Map<string, WritableAtom<SaveStatus>>();
  /**
   * Canvases whose last save failed, with none succeeding since. A canvas
   * leaves the set when a save succeeds, when the kind stores its newest
   * save late (`saveLanded`), or when its session closes: no later save can
   * run for a closed canvas, and the person was already told.
   */
  const failedSaves = new Set<string>();
  /**
   * Saves whose write has started and whose bookkeeping (`failedSaves`) is
   * not done yet, as promises that never reject. `idle` waits for them.
   */
  const savesInFlight = new Set<Promise<void>>();

  function currentSessionStatus(id: string): LeaseStatus | "none" {
    let newest: LeaseState | undefined;
    for (const lease of sessions.get(id)?.leases ?? []) {
      newest = lease;
    }
    return newest?.status.get() ?? "none";
  }

  function currentSaveStatus(id: string): SaveStatus {
    if (failedSaves.has(id)) {
      return "failed";
    }
    for (const lease of sessions.get(id)?.leases ?? []) {
      for (const entry of lease.flushes) {
        if (entry.pending) {
          return "saving";
        }
      }
    }
    return "saved";
  }

  function refreshSessionStatus(id: string): void {
    sessionStatusAtoms.get(id)?.set(currentSessionStatus(id));
  }

  function refreshSaveStatus(id: string): void {
    saveStatusAtoms.get(id)?.set(currentSaveStatus(id));
  }

  function wake(lease: LeaseState): void {
    const waiters = [...lease.waiters];
    lease.waiters.clear();
    for (const wakeUp of waiters) {
      wakeUp();
    }
  }

  function setStatus(
    session: Session,
    lease: LeaseState,
    status: LeaseStatus
  ): void {
    lease.status.set(status);
    if (status === "owner") {
      session.ownerSeen = true;
    }
    wake(lease);
    refreshSessionStatus(session.id);
  }

  /**
   * With the lock, the lease owns the canvas only while the canvas is listed
   * and its stored snapshot is the one the editor mounted with. A save that
   * landed between the editor's load and this answer, by another tab or an
   * older build, makes the copy stale (D2). Without `storedFingerprint` the
   * list alone decides, then `documents.beforeOwner` runs.
   */
  async function mayOwn(id: string, lease: LeaseState): Promise<boolean> {
    const [listed, stored] = await Promise.all([
      isListed(id),
      storedFingerprint === null ? lease.fingerprint : storedFingerprint(id),
    ]);
    if (!(listed && stored === lease.fingerprint)) {
      return false;
    }
    await documents?.beforeOwner(id);
    return true;
  }

  /** A lease meets its first lock answer. */
  function answerLease(session: Session, lease: LeaseState): void {
    if (lease.status.get() !== "opening") {
      return;
    }
    if (session.parked || session.lock === "waiting") {
      setStatus(session, lease, "reader");
      return;
    }
    mayOwn(session.id, lease)
      .catch((error: unknown) => {
        console.warn(
          `flow: could not check canvas ${session.id} before owning it`,
          error
        );
        return false;
      })
      .then((owns) => {
        if (!lease.released && lease.status.get() === "opening") {
          setStatus(session, lease, owns ? "owner" : "stale");
        }
      });
  }

  function answerSession(session: Session, lock: "held" | "waiting"): void {
    session.lock = lock;
    if (session.parked) {
      return;
    }
    for (const lease of session.leases) {
      const status = lease.status.get();
      if (status === "opening") {
        answerLease(session, lease);
      } else if (status === "reader" && lock === "held") {
        // A later grant never makes a reader owner: its copy may be old.
        setStatus(session, lease, "stale");
      }
    }
  }

  /** Runs inside a granted lock's callback; the lock is held until it settles. */
  function hold(session: Session): Promise<void> {
    if (session.phase === "closed") {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      session.releaseLock = resolve;
      answerSession(session, "held");
    });
  }

  async function requestLock(
    session: Session,
    manager: LockManagerLike,
    mode: LockModeLike
  ): Promise<void> {
    const name = lockName(session.id);
    const onFailure = (error: unknown) => {
      if (allowsConcurrentWriters !== undefined) {
        // An owner without the lock could overlap a writer in the other mode.
        console.warn(
          `flow: writer ownership could not be checked for canvas ${session.id}`,
          error
        );
        answerSession(session, "waiting");
      } else {
        console.warn(
          `flow: the lock request for canvas ${session.id} failed; saving without it`,
          error
        );
        answerSession(session, "held");
      }
    };
    let granted: boolean;
    try {
      granted = await manager.request(
        name,
        { ifAvailable: true, mode },
        (lock) => {
          if (lock === null) {
            answerSession(session, "waiting");
            return false;
          }
          return hold(session).then(() => true);
        }
      );
    } catch (error) {
      onFailure(error);
      return;
    }
    if (granted || session.phase === "closed") {
      return;
    }
    try {
      await manager.request(name, { mode, signal: session.abort.signal }, () =>
        hold(session)
      );
    } catch (error) {
      if (session.abort.signal.aborted) {
        return;
      }
      onFailure(error);
    }
  }

  function openSession(id: string): Session {
    const editorClosed = Promise.withResolvers<void>();
    let resolveClosed: () => void = () => undefined;
    const closed = new Promise<void>((resolve) => {
      resolveClosed = resolve;
    });
    const session: Session = {
      id,
      leases: new Set(),
      lock: "unanswered",
      phase: "open",
      closeAttempt: 0,
      ownerSeen: false,
      parked: isReadOnly?.() === true,
      concurrent: allowsConcurrentWriters?.() === true,
      changingMode: false,
      document: null,
      releaseLock: () => undefined,
      abort: new AbortController(),
      requestsSettled: Promise.resolve(),
      closed,
      resolveClosed,
      editorClosed: editorClosed.promise,
      resolveEditorClosed: editorClosed.resolve,
    };
    sessions.set(id, session);
    if (session.parked) {
      session.lock = "waiting";
    } else if (locks === null) {
      session.lock = "held";
    } else {
      const mode = session.concurrent ? "shared" : "exclusive";
      session.requestsSettled = requestLock(session, locks, mode);
    }
    return session;
  }

  async function close(session: Session, attempt: number): Promise<void> {
    // Queued writes finish first. The queue is the tab's, so this also waits
    // for other canvases' writes; it only delays the release a little.
    await queue.idle();
    if (session.closeAttempt !== attempt || session.phase !== "closing") {
      return;
    }
    session.phase = "closed";
    sessions.delete(session.id);
    const closingDocument = documents?.closed(session.id, session.document);
    session.resolveEditorClosed();
    if (failedSaves.delete(session.id)) {
      refreshSaveStatus(session.id);
    }
    const ended = Promise.all([
      settling.get(session.id),
      session.requestsSettled,
      closingDocument,
    ]).then(
      () => undefined,
      () => undefined
    );
    settling.set(session.id, ended);
    ended.then(() => {
      if (settling.get(session.id) === ended) {
        settling.delete(session.id);
      }
      session.resolveClosed();
    });
    if (closingDocument === undefined) {
      session.releaseLock();
    } else {
      closingDocument.then(session.releaseLock, session.releaseLock);
    }
    session.abort.abort();
  }

  function scheduleClose(session: Session): void {
    session.phase = "closing";
    session.closeAttempt += 1;
    const attempt = session.closeAttempt;
    setTimeout(() => {
      if (session.closeAttempt === attempt) {
        close(session, attempt);
      }
    }, 0);
  }

  /**
   * Starts the write now and keeps `failedSaves` to what it settled as. A
   * deleted canvas's refusal leaves `failedSaves` as it was, as a refusal
   * to a reader does.
   */
  async function writeSnapshot(
    canvasId: string,
    snapshot: FlowCanvasSnapshot,
    options: CanvasSaveOptions | undefined
  ): Promise<void> {
    try {
      await saveSnapshot(canvasId, snapshot, options);
    } catch (error) {
      if (!(error instanceof CanvasDeletedError)) {
        failedSaves.add(canvasId);
        refreshSaveStatus(canvasId);
      }
      throw error;
    }
    if (failedSaves.delete(canvasId)) {
      refreshSaveStatus(canvasId);
    }
  }

  function createLease(session: Session, state: LeaseState): CanvasLease {
    const canvasId = session.id;

    /** True when owner, false while opening; throws otherwise. */
    const checkOwner = (): boolean => {
      if (state.released) {
        throw new CanvasLeaseReleasedError(
          `The lease on canvas ${canvasId} was released`
        );
      }
      const status = state.status.get();
      if (status === "owner") {
        return true;
      }
      if (status === "opening") {
        return false;
      }
      throw new NotCanvasWriterError(
        `Canvas ${canvasId} is read-only in this tab`
      );
    };

    const assertOwner = async (): Promise<void> => {
      while (!checkOwner()) {
        await new Promise<void>((resolve) => {
          state.waiters.add(resolve);
        });
      }
    };

    return {
      canvasId,
      status: state.status,
      document: state.document,
      repairsAtOpen: documents === undefined,
      save: async (snapshot, options) => {
        // An owner writes inside this call, before it returns.
        if (!checkOwner()) {
          await assertOwner();
        }
        const writing = writeSnapshot(canvasId, snapshot, options);
        const done = writing.then(
          () => undefined,
          () => undefined
        );
        savesInFlight.add(done);
        done.then(() => savesInFlight.delete(done));
        await writing;
      },
      histories: histories({
        canvasId,
        queue,
        assertOwner,
        isLive: () => !state.released,
        now,
      }),
      whenOwner: assertOwner,
      registerFlush: (flush): FlushHandle => {
        if (state.released) {
          throw new CanvasLeaseReleasedError(
            `The lease on canvas ${canvasId} was released`
          );
        }
        const entry: FlushEntry = { flush, pending: false };
        state.flushes.add(entry);
        return {
          setPending: (pending) => {
            entry.pending = pending;
            refreshSaveStatus(canvasId);
          },
          unregister: () => {
            state.flushes.delete(entry);
            refreshSaveStatus(canvasId);
          },
        };
      },
      release: () => {
        if (state.released) {
          return;
        }
        state.released = true;
        session.leases.delete(state);
        wake(state);
        refreshSessionStatus(canvasId);
        refreshSaveStatus(canvasId);
        if (session.leases.size === 0) {
          scheduleClose(session);
        }
      },
    };
  }

  /**
   * Whether another tab has the canvas open (spec §6 step 1). While this
   * tab holds, or may still hold, the lock (a live or closing session, or
   * one whose request has not settled), only a request waiting in line
   * counts: the holder may be this tab, and a delete right after leaving a
   * canvas must not read its own closing session as another tab.
   */
  async function openElsewhere(id: string): Promise<boolean> {
    if (locks === null) {
      return false;
    }
    const session = sessions.get(id);
    if (session?.lock === "waiting") {
      return true;
    }
    const mayHold = session !== undefined || settling.has(id);
    let state: { held?: LockInfoLike[]; pending?: LockInfoLike[] };
    try {
      state = await locks.query();
    } catch (error) {
      console.warn(`flow: could not ask who holds canvas ${id}`, error);
      return false;
    }
    const name = lockName(id);
    const names = (entries: LockInfoLike[] | undefined) =>
      (entries ?? []).some((entry) => entry.name === name);
    return names(state.pending) || (!mayHold && names(state.held));
  }

  return {
    lease: (id, fingerprint) => {
      let session = sessions.get(id);
      if (session === undefined) {
        session = openSession(id);
      } else if (session.phase === "closing" && !session.changingMode) {
        session.phase = "open";
        session.closeAttempt += 1;
      }
      // A kind that edits a document: a lease whose live document has
      // closed since `load` (or that has none) is stale at once (sync spec
      // §7), so the route reloads and loads afresh.
      const document =
        documents === undefined || session.changingMode
          ? null
          : documents.take(id, fingerprint);
      const usable = document !== null && !document.doc.isDestroyed;
      if (usable && (session.document?.doc.isDestroyed ?? true)) {
        // The first lease's document, or a fresh one once that was
        // destroyed under the session: `closed` hears the one still open.
        session.document = document;
      }
      const state: LeaseState = {
        status: atom<LeaseStatus>(
          !session.changingMode && (documents === undefined || usable)
            ? "opening"
            : "stale"
        ),
        fingerprint,
        released: false,
        waiters: new Set(),
        flushes: new Set(),
        document,
      };
      if (usable) {
        // A copy destroyed while a lease holds it (one that diverged from
        // its rows, sync spec §7) leaves the lease stale: the route reloads
        // and `load` opens a fresh copy.
        document.doc.on("destroy", () => {
          if (!state.released && state.status.get() !== "stale") {
            setStatus(session, state, "stale");
          }
        });
      }
      if (session.changingMode) {
        state.released = true;
        return createLease(session, state);
      }
      session.leases.add(state);
      refreshSessionStatus(id);
      if (session.lock !== "unanswered") {
        answerLease(session, state);
      }
      return createLease(session, state);
    },
    whenClosed: (id) =>
      sessions.get(id)?.closed ?? settling.get(id) ?? Promise.resolve(),
    whenEditorClosed: (id) =>
      sessions.get(id)?.editorClosed ?? Promise.resolve(),
    whenEditingModeSettled: (id) => {
      return modeClosures.get(id) ?? Promise.resolve();
    },
    setEditingMode: (mode, flush) => {
      const readOnly = mode === "recovery";
      const changed = [...sessions.values()].filter(
        (session) =>
          !session.changingMode &&
          (session.parked !== readOnly ||
            (!readOnly && session.concurrent !== (mode === "server")))
      );
      if (
        changed.some((session) =>
          [...session.leases].some((lease) => lease.status.get() === "owner")
        )
      ) {
        flush();
      }
      for (const session of changed) {
        if (readOnly) {
          session.parked = true;
          for (const lease of session.leases) {
            if (lease.status.get() !== "stale") {
              setStatus(session, lease, "reader");
            }
          }
          continue;
        }
        // A stale mount reloads. Drain and release the old lock before that
        // loader takes its copy, even if React has yet to clean up the mount.
        session.changingMode = true;
        modeClosures.set(session.id, session.closed);
        session.closed.then(() => modeClosures.delete(session.id));
        for (const lease of session.leases) {
          setStatus(session, lease, "stale");
          lease.released = true;
        }
        session.leases.clear();
        scheduleClose(session);
      }
    },
    sessionStatus: (id) => {
      let store = sessionStatusAtoms.get(id);
      if (store === undefined) {
        store = atom(currentSessionStatus(id));
        sessionStatusAtoms.set(id, store);
      }
      return store;
    },
    openElsewhere,
    saveStatus: (id) => {
      let store = saveStatusAtoms.get(id);
      if (store === undefined) {
        store = atom(currentSaveStatus(id));
        saveStatusAtoms.set(id, store);
      }
      return store;
    },
    saveLanded: (id) => {
      if (failedSaves.delete(id)) {
        refreshSaveStatus(id);
      }
    },
    isOwner: (id) => {
      const session = sessions.get(id);
      if (session === undefined || session.parked || session.lock !== "held") {
        return false;
      }
      // No lease left, or only leases still opening (one taken while the
      // writer's session closed revives it): the tab writes as it did, so a
      // write asked while owner lands; a fresh session has not owned.
      const leases = [...session.leases];
      if (leases.every((lease) => lease.status.get() === "opening")) {
        return session.ownerSeen;
      }
      return leases.some((lease) => lease.status.get() === "owner");
    },
    isOpen: (id) => sessions.has(id),
    openIds: () => [...sessions.keys()],
    idle: async () => {
      const flushes: Array<() => void> = [];
      for (const session of sessions.values()) {
        for (const lease of session.leases) {
          for (const entry of lease.flushes) {
            flushes.push(entry.flush);
          }
        }
      }
      // A flush starts its save at once while its lease is owner; the save may
      // still be writing, so a failed one is in `failedSaves` only after the
      // saves in flight have settled.
      for (const flush of flushes) {
        flush();
      }
      await Promise.all(savesInFlight);
      const { errors } = await queue.idle();
      const writeFailed = errors.some(
        (error) =>
          !(
            error instanceof NotCanvasWriterError ||
            error instanceof CanvasLeaseReleasedError ||
            error instanceof HistoryUnreadableError ||
            error instanceof CanvasDeletedError
          )
      );
      return { failed: writeFailed || failedSaves.size > 0 };
    },
  };
}
