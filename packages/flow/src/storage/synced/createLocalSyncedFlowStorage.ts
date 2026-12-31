import { CANVAS_DELETED_KEY, CANVAS_META, canvasDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { atom } from "nanostores";
import { readCanvasSnapshot } from "@/canvasDoc/readCanvasSnapshot";
import {
  CANVAS_NOT_CURRENT_REASON,
  DEVICE_ID_KEY,
  SYNCED_FINGERPRINT,
} from "@/storage/constants";
import { NotCanvasWriterError, SyncOfflineError } from "@/storage/errors";
import { createLocalMedia } from "@/storage/local/media/createLocalMedia";
import { createMediaStores } from "@/storage/local/media/createMediaStores";
import { createCanvasSessions } from "@/storage/session/createCanvasSessions";
import { createRecordQueue } from "@/storage/session/createRecordQueue";
import type {
  LoadedCanvasRead,
  LocalSyncedCopyOptions,
  StorageTimers,
  SyncedFlowStorageOptions,
} from "@/storage/types";
import { isRecord } from "@/utils/isRecord";
import { closeCanvasCopy } from "./closeCanvasCopy";
import {
  INITIAL_SYNC_STATUS,
  SYNC_DELETED_STORE,
  SYNC_DOCS_STORE,
  SYNC_META_CONFIRMED_EMPTY_CANVAS_KEY,
  SYNC_META_STORE,
  SYNC_OVERLAYS_STORE,
  SYNC_ROWS_STORE,
} from "./constants";
import { createCanvasCopies } from "./createCanvasCopies";
import { createEditingLock } from "./createEditingLock";
import { createSyncedHistories } from "./createSyncedHistories";
import { createSyncTabChannel } from "./createSyncTabChannel";
import { isCanvasDeleted } from "./isCanvasDeleted";
import { isDocCounters } from "./isDocCounters";
import { readCopiesOwed } from "./readCopiesOwed";
import { readHeldCanvas } from "./readHeldCanvas";
import { readSyncLastOpened } from "./readSyncLastOpened";
import { startLocalSyncedTab } from "./startLocalSyncedTab";
import type { SyncedFlowStorage, SyncStatus, SyncTabChannel } from "./types";
import { withCanvasOverlay } from "./withCanvasOverlay";

/** A copy has a fixed admission attempt and no client, durable writer, or remote. */
export function createLocalSyncedFlowStorage(
  options: SyncedFlowStorageOptions,
  admission: LocalSyncedCopyOptions,
  timers: StorageTimers
): SyncedFlowStorage {
  const { locks, localStorage, now } = options;
  const { personId, world, storeId, recheck, onInvalidated } = admission;
  const stop = new AbortController();
  const signal = AbortSignal.any([stop.signal, admission.signal]);
  const channel = options.channel ?? ((name) => new BroadcastChannel(name));
  const noop = () => undefined;
  const editing = createEditingLock({ locks, signal, channel, reload: noop });
  const $status = atom<SyncStatus>({ ...INITIAL_SYNC_STATUS, copyOnly: true });
  const media = createLocalMedia({
    stores: createMediaStores(options.indexedDB, {
      existingOnly: true,
      signal,
    }),
    localStorage,
    locks,
    now,
    localOnly: true,
  });

  type Tab = Awaited<ReturnType<typeof startLocalSyncedTab>>;
  let tab: Tab | null = null;
  let starting: Promise<Tab> | null = null;
  let port: SyncTabChannel | null = null;

  const copies = createCanvasCopies({
    timers,
    close: (canvasId, doc) => {
      if (tab !== null) {
        closeCanvasCopy(tab.live, canvasId, doc);
      }
    },
  });

  const close = (): void => stop.abort();
  signal.addEventListener(
    "abort",
    () => {
      copies.close();
      port?.close();
      tab?.close();
      tab = null;
      $status.set({ ...INITIAL_SYNC_STATUS, copyOnly: true });
    },
    { once: true }
  );

  const invalidate = (): void => {
    if (!signal.aborted) {
      close();
      onInvalidated();
    }
  };

  const open = async (): Promise<Tab> => {
    signal.throwIfAborted();
    // Subscribe before asking for the shared hold. The app's attempt signal
    // also covers its installation-wide transition and page lifecycle.
    port = createSyncTabChannel({ channel, personId });
    port.onSignOut((type) => {
      if (type === "signing-out") {
        editing.setSigningOut(true);
        invalidate();
      }
    });
    try {
      const current = await startLocalSyncedTab({
        personId,
        scope: { world, storeId },
        indexedDB: options.indexedDB ?? indexedDB,
        localStorage,
        signal,
        editing,
        recheck,
        onConnectionLost: invalidate,
      });
      signal.throwIfAborted();
      tab = current;
      $status.set({
        ...INITIAL_SYNC_STATUS,
        copyOnly: true,
        listKnown: current.list.kind === "present",
        world: { kind: "ok", name: world },
      });
      return current;
    } catch (error) {
      port.close();
      throw error;
    }
  };

  // No pending proof, lock answer, or IDB request may return a view after the
  // attempt ended. The underlying open owns cleanup of any late resources.
  const whileActive = async <T>(read: () => Promise<T>): Promise<T> => {
    signal.throwIfAborted();
    const canceled = Promise.withResolvers<never>();
    const abort = () => canceled.reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    try {
      const result = await Promise.race([canceled.promise, read()]);
      signal.throwIfAborted();
      return result;
    } finally {
      signal.removeEventListener("abort", abort);
    }
  };

  const started = (): Promise<Tab> => {
    signal.throwIfAborted();
    starting ??= open();
    return starting;
  };

  const offline = async (): Promise<never> => {
    throw new SyncOfflineError("This session is viewing a saved copy");
  };
  const readOnly = async (): Promise<never> => {
    throw new NotCanvasWriterError("This saved copy is read-only");
  };
  const sessions = createCanvasSessions({
    locks,
    queue: createRecordQueue(),
    isListed: async () => false,
    storedFingerprint: null,
    isReadOnly: () => true,
    saveSnapshot: readOnly,
    histories: (input) => {
      signal.throwIfAborted();
      if (tab === null) {
        throw new Error("The saved copy has not opened");
      }
      return createSyncedHistories({ ...input, live: tab.live });
    },
    now,
    documents: {
      take: copies.take,
      beforeOwner: readOnly,
      closed: copies.closed,
    },
  });

  let loads = 0;
  let copyId: string | undefined;
  let fields: ReturnType<typeof options.fields> | undefined;
  const load = async (canvasId: string): Promise<LoadedCanvasRead> => {
    const current = await started();
    if (current.list.kind === "unreadable") {
      return current.list;
    }
    if (current.list.kind !== "present") {
      return { kind: "waiting" };
    }
    fields ??= options.fields();
    const classifier = await fields;
    signal.throwIfAborted();
    const db = current.database.db;
    const tx = db.transaction([
      SYNC_DELETED_STORE,
      SYNC_DOCS_STORE,
      SYNC_META_STORE,
      SYNC_OVERLAYS_STORE,
      SYNC_ROWS_STORE,
    ]);
    await current.checkScope(tx);
    if (await isCanvasDeleted(tx, canvasId)) {
      return { kind: "waiting" };
    }
    try {
      const counters: unknown = await promisifyRequest(
        tx.objectStore(SYNC_DOCS_STORE).get(canvasDocId(canvasId))
      );
      const owed = await readCopiesOwed(tx, { strict: true });
      if (
        owed.has(canvasId) ||
        (isDocCounters(counters) && counters.owedAcknowledged)
      ) {
        return { kind: "waiting" };
      }
      const held = await readHeldCanvas(db, null, canvasId, tx);
      const entry = current.list.value.find(({ id }) => id === canvasId);
      if (!held.rows) {
        if (entry?.nodeCount !== 0) {
          return { kind: "waiting" };
        }
        if (
          held.overlay === null ||
          Object.keys(held.overlay.nodes).length > 0
        ) {
          const confirmation: unknown = await promisifyRequest(
            tx
              .objectStore(SYNC_META_STORE)
              .get([SYNC_META_CONFIRMED_EMPTY_CANVAS_KEY, canvasId])
          );
          if (
            !isRecord(confirmation) ||
            confirmation.world !== world ||
            confirmation.storeId !== storeId
          ) {
            return { kind: "waiting" };
          }
        }
      }
      const doc = await current.live.open(canvasDocId(canvasId), tx);
      signal.throwIfAborted();
      if (doc.getMap(CANVAS_META).get(CANVAS_DELETED_KEY) === true) {
        current.live.close(canvasDocId(canvasId));
        return { kind: "waiting" };
      }
      const lists = readCanvasSnapshot(doc, classifier);
      copyId ??= crypto.randomUUID();
      loads += 1;
      const fingerprint = `${SYNCED_FINGERPRINT}:${copyId}:${loads}`;
      copies.loaded(canvasId, fingerprint, {
        doc,
        loaded: { ...lists, viewport: null },
      });
      return {
        kind: "present",
        value: {
          snapshot: withCanvasOverlay(lists, held.overlay, classifier),
          fingerprint,
        },
      };
    } catch (error) {
      signal.throwIfAborted();
      return { kind: "unreadable", reason: String(error) };
    }
  };

  const listen = () => noop;
  return {
    deviceId: () => localStorage.getItem(DEVICE_ID_KEY) ?? "",
    readLocalCopyScope: async () => null,
    account: {
      $signingOut: editing.$signingOut,
      pending: offline,
      pendingFor: offline,
      notMine: async () => false,
      setNotMine: readOnly,
      legacySkipped: async () => [],
      addLegacySkipped: readOnly,
      beginSignOut: readOnly,
      clearSignOut: readOnly,
      cancelSignOut: readOnly,
      forget: readOnly,
      recover: readOnly,
    },
    sync: {
      $status,
      whenCanvasCurrent: async () => "copy",
      whenListCurrent: () =>
        whileActive(async () =>
          (await started()).list.kind === "present" ? "copy" : "unknown"
        ),
      onListChange: listen,
      onChangeRefused: listen,
      onCanvasDeleted: listen,
      onVersionsSaved: listen,
      probeCanvas: offline,
      useServerWorld: offline,
      versions: offline,
      deletedVersions: offline,
      restoreVersion: offline,
      restoreAsNew: offline,
      sendCanvas: async () => false,
      connectivityChanged: noop,
    },
    generation: {
      outbox: readOnly,
      openProtected: async () => null,
      hasRetainedGeneration: async () => true,
      readProtectedInput: async () => undefined,
      discardDiagnostic: async () => false,
      confirmTarget: async () => "unavailable",
      readLocalMedia: async () => undefined,
      send: async () => ({ nextAttemptAt: null }),
    },
    canvases: {
      list: () =>
        whileActive(async () => {
          const list = (await started()).list;
          return list.kind === "present"
            ? {
                kind: "present",
                value: list.value.map((entry) => ({ ...entry })),
              }
            : { ...list };
        }),
      lastOpened: () =>
        whileActive(async () => {
          const current = await started();
          const { db } = current.database;
          await current.checkScope(db.transaction(SYNC_META_STORE));
          return await readSyncLastOpened(db);
        }),
      load: (id) => whileActive(() => load(id)),
      readForExport: async () => ({
        kind: "unreadable",
        reason: CANVAS_NOT_CURRENT_REASON,
      }),
      lease: (id, fingerprint) => {
        signal.throwIfAborted();
        return sessions.lease(id, fingerprint);
      },
      whenClosed: sessions.whenClosed,
      saveStatus: sessions.saveStatus,
      sessionStatus: sessions.sessionStatus,
      openElsewhere: async () => false,
      hasPendingGeneration: async () => false,
      rebuildList: readOnly,
      setLastOpened: readOnly,
      create: readOnly,
      rename: readOnly,
      remove: readOnly,
      adopt: readOnly,
      wasMoved: async () => false,
      replaceRefusal: readOnly,
      reopen: noop,
    },
    media: {
      ...media,
      get: (hash) =>
        whileActive(async () => {
          const current = await started();
          if (current.list.kind !== "present") {
            return undefined;
          }
          await current.checkScope(
            current.database.db.transaction(SYNC_META_STORE)
          );
          return await media.get(hash);
        }),
    },
    idle: async () => ({ failed: false }),
    close,
  };
}
