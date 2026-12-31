import type { Edge, Node } from "@xyflow/react";
import { useReactFlow, useStoreApi } from "@xyflow/react";
import type { ReadableAtom } from "nanostores";
import * as React from "react";
import { flushSync } from "react-dom";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import type { FlowCanvasSnapshot } from "@/canvases/types";
import { SAVE_FAILED_MESSAGE } from "@/editor/constants";
import { createLeavePreparation } from "@/editor/createLeavePreparation";
import { usePresentationMode } from "@/editor/FlowInteractionContext";
import { patchChangedDataKeys } from "@/editor/patchChangedDataKeys/patchChangedDataKeys";
import { takeBackDataPatch } from "@/editor/takeBackDataPatch/takeBackDataPatch";
import { useLeaseWriterStatus } from "@/editor/useLeaseWriterStatus/useLeaseWriterStatus";
import { withDocumentValues } from "@/editor/withDocumentValues/withDocumentValues";
import { useCanvasLease } from "@/storage/CanvasLeaseContext";
import {
  CanvasDeletedError,
  CanvasLeaseReleasedError,
  NotCanvasWriterError,
} from "@/storage/errors";
import type {
  CanvasSaveOptions,
  FlowStorage,
  FlushHandle,
  SaveStatus,
} from "@/storage/types";

/**
 * "owner" while this editor's lease is owner, "reader" otherwise. Without Web
 * Locks the lease is owner, so there is no "unsupported" any more (D13).
 */
export type CanvasWriterStatus = "owner" | "reader";

export { NotCanvasWriterError };

export type StrictNodeDataWriteOptions = {
  /**
   * The data keys the patch builds on as the attached canvas document holds
   * them (sync spec §10, "Ledger writes read the ledger from the document"):
   * the data the patch receives, and the values a take-back restores, carry
   * each of these keys as `useCanvasDoc().dataValue` answers it, absent when
   * the document lacks it, never the store's value, which can lag a remote
   * patch still in React Flow's queue. With no document attached
   * (`INERT_CANVAS_DOC`) the store's data, as for every other key.
   */
  documentKeys?: readonly string[];
  /**
   * The write is a job driver's heartbeat (sync spec §10): its save is
   * `lease.save(snapshot, { heartbeat: true })`, which moves no `editedAt`.
   * An edit's autosave still waiting is saved first, unmarked, so the edit
   * still counts.
   */
  heartbeat?: boolean;
};

/**
 * A ledger write: `patch` gets the node's data and answers the data to write,
 * or `null` to write nothing (sync spec §10: a driver that finds its batch
 * taken over or replaced writes nothing), in which case nothing is patched or
 * saved and a waiting autosave is left to run.
 *
 * `patch` is called once per write, in the write's own synchronous turn,
 * before anything is patched or saved, and never again for that write: not
 * after a save that rejects, and never as a dry run. So a patch may act on
 * what it decides (`useMediaJobBatch` stops driving a lost batch, sending its
 * cancels, from inside it). It is not called when the write is refused
 * before that turn (this tab is not the writer, the editor closed) or the
 * node is gone.
 */
export type StrictNodeDataWrite = (
  nodeId: string,
  patch: (data: Record<string, unknown>) => Record<string, unknown> | null,
  options?: StrictNodeDataWriteOptions
) => Promise<void>;

type FlowPersistenceContextValue = {
  status: CanvasWriterStatus;
  strictNodeDataWrite: StrictNodeDataWrite;
  scheduleAutosave: () => void;
  saveSnapshot: (snapshot: FlowCanvasSnapshot) => Promise<void>;
  cancelPendingAutosave: () => void;
  leavePreparation: ReturnType<typeof createLeavePreparation> | null;
};

const FlowPersistenceContext =
  React.createContext<FlowPersistenceContextValue | null>(null);

const AUTOSAVE_DEBOUNCE_MS = 500;
const LEAVE_SAVE_FAILED_MESSAGE =
  "Could not save your last canvas change. Try updating again.";

/**
 * Saves the canvas through the editor's lease. Autosave waits 500 ms after
 * the last change and runs only while the lease is owner. `scheduleAutosave`
 * keeps one identity for the provider's life and reads the status when it is
 * called, so a status change never schedules a save.
 *
 * The provider registers its flush with the lease in a layout effect. The
 * cleanup runs before React Flow's `StoreUpdater` empties the store (a
 * component's layout cleanups run before its children's), unregisters the
 * flush and marks the provider disposed. The same cleanup first makes a
 * waiting autosave (D1). StrictMode's extra cleanup and setup at mount leave
 * the provider live.
 *
 * A failed save is logged, and the first of a run of failures calls `notify`;
 * a write refused because this tab is not the writer, because the editor
 * closed, or because the canvas was deleted (`CanvasDeletedError`, sync spec
 * §7), is not a failure. A run ends when a save succeeds, or when the
 * canvas's save status leaves `failed` (the synced kind stores a failed save
 * once its retried batch commits, sync spec §7).
 */
export function FlowPersistenceProvider({
  children,
  notify,
  saveStatus,
  leaveStorageIdle,
}: {
  children: React.ReactNode;
  /** Shows a failed save; FlowEditor passes its own `notify`. */
  notify?: (message: string) => void;
  /** The canvas's save status (`storage.canvases.saveStatus`); FlowEditor passes it. */
  saveStatus?: ReadableAtom<SaveStatus>;
  leaveStorageIdle?: FlowStorage["idle"];
}) {
  const lease = useCanvasLease();
  const leaseStatus = useLeaseWriterStatus();
  const presentation = usePresentationMode();
  const status = presentation ? "reader" : leaseStatus;
  // `useReactFlow` returns a new object once the viewport initialises; a ref
  // keeps every callback below at one identity.
  const reactFlow = useReactFlow<Node, Edge>();
  const store = useStoreApi();
  const reactFlowRef = React.useRef(reactFlow);
  reactFlowRef.current = reactFlow;
  const canvasDoc = useCanvasDoc();
  const canvasDocRef = React.useRef(canvasDoc);
  canvasDocRef.current = canvasDoc;
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const runningSavesRef = React.useRef(0);
  const flushHandleRef = React.useRef<FlushHandle | null>(null);
  const disposedRef = React.useRef(true);
  const ledgerChainRef = React.useRef<Promise<void>>(Promise.resolve());
  // Read through a ref: a caller passing a new `notify` on every render must
  // not give `save` a new identity.
  const notifyRef = React.useRef(notify);
  notifyRef.current = notify;
  // True from a failed save until one succeeds or the save status leaves
  // `failed`: a run of failures is shown once.
  const failingRef = React.useRef(false);
  const failedSavesRef = React.useRef(0);
  React.useEffect(
    () =>
      saveStatus?.listen((next) => {
        if (next !== "failed") {
          failingRef.current = false;
        }
      }),
    [saveStatus]
  );

  const syncPending = React.useCallback(() => {
    flushHandleRef.current?.setPending(
      timerRef.current !== null || runningSavesRef.current > 0
    );
  }, []);

  const cancelPendingAutosave = React.useCallback(() => {
    if (timerRef.current === null) {
      return;
    }
    clearTimeout(timerRef.current);
    timerRef.current = null;
    syncPending();
  }, [syncPending]);

  const save = React.useCallback(
    async (snapshot: FlowCanvasSnapshot, options?: CanvasSaveOptions) => {
      runningSavesRef.current += 1;
      syncPending();
      try {
        await lease.save(snapshot, options);
        failingRef.current = false;
      } catch (error) {
        // A refusal because this tab is not the writer, because the editor
        // closed, or because the canvas was deleted, is not a failed save.
        if (
          !(
            error instanceof NotCanvasWriterError ||
            error instanceof CanvasLeaseReleasedError ||
            error instanceof CanvasDeletedError
          )
        ) {
          failedSavesRef.current += 1;
          console.warn("flow: the canvas could not be saved", error);
          if (!failingRef.current) {
            failingRef.current = true;
            notifyRef.current?.(SAVE_FAILED_MESSAGE);
          }
        }
        throw error;
      } finally {
        runningSavesRef.current -= 1;
        syncPending();
      }
    },
    [lease, syncPending]
  );

  const saveNow = React.useCallback(() => {
    timerRef.current = null;
    if (disposedRef.current || lease.status.get() !== "owner") {
      syncPending();
      return;
    }
    // The snapshot is taken now, when the save is asked for, with the
    // geometry the canvas last came to rest in (Yjs editor model, row 12).
    const { nodes, edges, viewport } = canvasDocRef.current.settle(
      reactFlowRef.current.toObject()
    );
    // `save` reports a failure itself; the next change tries again.
    save({ nodes, edges, viewport }).catch(() => undefined);
  }, [lease, save, syncPending]);

  const scheduleAutosave = React.useCallback(() => {
    if (disposedRef.current || lease.status.get() !== "owner") {
      return;
    }
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(saveNow, AUTOSAVE_DEBOUNCE_MS);
    syncPending();
  }, [lease, saveNow, syncPending]);

  // Geometry reaches the document on a quiet frame, which a hidden or busy
  // tab runs late. An autosave that ran before it stored the older geometry
  // `settle` gave then, and the write itself changes no store state the
  // autosave watcher sees, so it schedules the save.
  React.useEffect(
    () => canvasDoc.onQuietWrite(scheduleAutosave),
    [canvasDoc, scheduleAutosave]
  );

  // One save through the same path as autosave, so its failure shows the
  // same way. Used by the editor's migration save.
  const saveSnapshot = React.useCallback(
    (snapshot: FlowCanvasSnapshot) =>
      disposedRef.current
        ? Promise.reject(
            new CanvasLeaseReleasedError("The canvas editor has closed")
          )
        : save(snapshot),
    [save]
  );

  React.useLayoutEffect(() => {
    // A mode change can release the reader between render and this commit.
    // Its stale watcher already requested a fresh loader snapshot and lease.
    if (lease.status.get() === "stale") {
      disposedRef.current = true;
      return;
    }
    disposedRef.current = false;
    const handle = lease.registerFlush(() => {
      if (timerRef.current === null) {
        return;
      }
      clearTimeout(timerRef.current);
      saveNow();
    });
    flushHandleRef.current = handle;
    return () => {
      // The waiting save is made now, through the lease, which is still
      // live: FlowEditor releases it in a passive cleanup, later. A
      // component's layout cleanups run before its children's, so React
      // Flow's StoreUpdater has not emptied the store yet and `toObject()`
      // reads the canvas as shown (D1).
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        saveNow();
      }
      handle.unregister();
      flushHandleRef.current = null;
      disposedRef.current = true;
    };
  }, [lease, saveNow]);

  // Ledger writes run one at a time: batch runs go two at a time and
  // observers in parallel, and each write builds on the ledger it finds in
  // the node's data. Each write waits for the one before it and for the lease
  // to be owner (sync spec §7, "The ledger write", row 20). Then, in one
  // synchronous turn, it checks that the editor is still mounted, cancels a
  // waiting autosave, patches the node with `flushSync` (the canvas
  // document's store pass runs inside that flush and writes the patch into
  // the document; React Flow applies `updateNode` from a queue in a layout
  // effect) and takes the snapshot, which therefore holds the patch (a patch
  // that answers null writes nothing and saves nothing). It saves
  // that snapshot; a save that rejects takes the patch back, through the same
  // `flushSync`, and throws, so the caller sends nothing. Nothing reads the
  // store after an await except the next write's own synchronous turn and
  // the take-back. The data the patch builds on is the store node's, with
  // each of `documentKeys` read from the attached document in that same turn
  // (sync spec §10): the patch, the keys it changed and the take-back are
  // all judged against what the document holds. A heartbeat's write saves
  // marked `heartbeat` (§10), after saving a waiting autosave as itself.
  const strictNodeDataWrite = React.useCallback<StrictNodeDataWrite>(
    (nodeId, patch, options) => {
      const write = async () => {
        if (presentation) {
          throw new NotCanvasWriterError("This demo is read-only");
        }
        // A reader or stale lease rejects with NotCanvasWriterError, a
        // released one with CanvasLeaseReleasedError; the caller sees either.
        await lease.whenOwner();
        if (disposedRef.current) {
          throw new CanvasLeaseReleasedError("The canvas editor has closed");
        }
        const flow = reactFlowRef.current;
        const target = flow.getNodes().find((node) => node.id === nodeId);
        const canvasDoc = canvasDocRef.current;
        const before =
          target === undefined
            ? null
            : canvasDoc.$doc.get() === null
              ? target.data
              : withDocumentValues(
                  target.data,
                  options?.documentKeys ?? [],
                  (key) => canvasDoc.dataValue(nodeId, key)
                );
        const after = before === null ? null : patch(before);
        if (before !== null && after === null) {
          // The patch declined: nothing to write, so nothing to save, and a
          // waiting autosave keeps its turn.
          return;
        }
        const heartbeat = options?.heartbeat === true;
        if (heartbeat && timerRef.current !== null) {
          // A heartbeat's save moves no `editedAt` (sync spec §10): the
          // edit whose autosave waits is saved first, as itself.
          clearTimeout(timerRef.current);
          saveNow();
        }
        cancelPendingAutosave();
        const written =
          before === null || after === null ? null : { before, after };
        // Only the keys the patch changed are written, here and in the
        // take-back: typing that lands while the save is pending stays
        // (Yjs editor model, row 23).
        const apply = (
          change: (live: Record<string, unknown>) => Record<string, unknown>
        ) => {
          flushSync(() => {
            flow.updateNode(nodeId, (node) => ({ data: change(node.data) }));
          });
        };
        if (written !== null) {
          apply((live) =>
            patchChangedDataKeys(live, written.before, written.after)
          );
          // The patch is a store change, so the autosave watcher scheduled a
          // save inside the flush. The snapshot saved next holds the patch;
          // a save of its own, at the debounce or at unmount, would store
          // the patch whatever this save answers.
          cancelPendingAutosave();
        }
        const { nodes, edges, viewport } = canvasDocRef.current.settle(
          flow.toObject()
        );
        try {
          await save(
            { nodes, edges, viewport },
            heartbeat ? { heartbeat: true } : undefined
          );
        } catch (error) {
          if (written !== null && !disposedRef.current) {
            apply((live) =>
              takeBackDataPatch(live, written.before, written.after)
            );
          }
          throw error;
        }
      };
      const result = ledgerChainRef.current.then(write, write);
      ledgerChainRef.current = result.then(
        () => undefined,
        () => undefined
      );
      return result;
    },
    [cancelPendingAutosave, lease, save, saveNow, presentation]
  );

  const leavePreparation = React.useMemo(
    () =>
      leaveStorageIdle === undefined
        ? null
        : createLeavePreparation(lease, async (signal, writer) => {
            const failedSaves = failedSavesRef.current;
            const unchanged = (before: ReturnType<typeof store.getState>) => {
              const after = store.getState();
              return (
                before.nodes === after.nodes &&
                before.edges === after.edges &&
                before.transform === after.transform &&
                !canvasDocRef.current.hasPendingGeometry() &&
                !after.nodes.some((node) => node.dragging || node.resizing)
              );
            };
            const frame = () =>
              new Promise<void>((resolve) =>
                requestAnimationFrame(() => resolve())
              );
            const confirmLocalWrites = async () => {
              const saved = await leaveStorageIdle().catch(() => ({
                failed: true,
              }));
              signal.throwIfAborted();
              if (saved.failed || failedSavesRef.current !== failedSaves) {
                throw new Error(LEAVE_SAVE_FAILED_MESSAGE);
              }
            };
            if (!writer) {
              await confirmLocalWrites();
              return;
            }
            // React Flow applies queued store writes in a layout effect.
            // Let its frame and the document bridge's quiet write finish
            // before idle starts the debounced autosave.
            for (;;) {
              signal.throwIfAborted();
              const before = store.getState();
              await frame();
              await frame();
              signal.throwIfAborted();
              if (!unchanged(before)) {
                continue;
              }
              if (failingRef.current && timerRef.current === null) {
                scheduleAutosave();
              }
              const queuedLedger = ledgerChainRef.current;
              await confirmLocalWrites();
              await queuedLedger;
              signal.throwIfAborted();
              if (failedSavesRef.current !== failedSaves) {
                throw new Error(LEAVE_SAVE_FAILED_MESSAGE);
              }
              if (
                unchanged(before) &&
                timerRef.current === null &&
                queuedLedger === ledgerChainRef.current
              ) {
                await confirmLocalWrites();
                if (
                  !unchanged(before) ||
                  queuedLedger !== ledgerChainRef.current
                ) {
                  continue;
                }
                return;
              }
            }
          }),
    [lease, leaveStorageIdle, scheduleAutosave, store]
  );

  const value = React.useMemo(
    () => ({
      status,
      strictNodeDataWrite,
      scheduleAutosave,
      saveSnapshot,
      cancelPendingAutosave,
      leavePreparation,
    }),
    [
      cancelPendingAutosave,
      leavePreparation,
      saveSnapshot,
      scheduleAutosave,
      status,
      strictNodeDataWrite,
    ]
  );

  return (
    <FlowPersistenceContext.Provider value={value}>
      {children}
    </FlowPersistenceContext.Provider>
  );
}

export function useFlowLeavePreparation() {
  return React.useContext(FlowPersistenceContext)?.leavePreparation ?? null;
}

const noPreparation = () => false;
const subscribeWithoutPreparation = () => () => undefined;

export function useFlowWorkBlocked(): boolean {
  const preparation = useFlowLeavePreparation();
  return React.useSyncExternalStore(
    preparation?.subscribe ?? subscribeWithoutPreparation,
    preparation?.isBlocked ?? noPreparation,
    noPreparation
  );
}

export function useStrictNodeDataWrite(): StrictNodeDataWrite {
  const context = React.useContext(FlowPersistenceContext);
  if (context === null) {
    throw new Error("useStrictNodeDataWrite requires FlowPersistenceProvider");
  }
  return context.strictNodeDataWrite;
}

export function useCanvasWriterStatus(): CanvasWriterStatus {
  const context = React.useContext(FlowPersistenceContext);
  if (context === null) {
    throw new Error("useCanvasWriterStatus requires FlowPersistenceProvider");
  }
  return context.status;
}

export function useFlowPersistence(): FlowPersistenceContextValue {
  const context = React.useContext(FlowPersistenceContext);
  if (context === null) {
    throw new Error("useFlowPersistence requires FlowPersistenceProvider");
  }
  return context;
}
