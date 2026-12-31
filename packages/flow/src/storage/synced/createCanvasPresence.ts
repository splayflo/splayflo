import { promisifyRequest } from "idb-keyval";
import type { LockManagerLike } from "@/storage/types";
import { isRecord } from "@/utils/isRecord";
import { SYNC_META_STORE } from "./constants";
import { inSyncTransaction } from "./inSyncTransaction";
import { withWebLockIfFree } from "./withWebLockIfFree";

const RECORD_PREFIX = "canvasPresence:";
const MAINTENANCE_PREFIX = "canvasMaintenance:";
const FENCE_RECHECK_MS = 10;

type PresenceRecord = {
  canvases: string[];
  verifiable: boolean;
};

export type CheckCanvasMaintenance = (tx: IDBTransaction) => Promise<void>;

class CanvasMaintenanceLostError extends Error {}

/** Run a canvas-scoped destructive write inside the gate, or defer on `ran: false`. */
export type CanvasMaintenance = <T>(
  canvasId: string,
  task: (check: CheckCanvasMaintenance) => Promise<T>
) => Promise<{ ran: true; value: T } | { ran: false }>;

function isPresenceRecord(value: unknown): value is PresenceRecord {
  return (
    isRecord(value) &&
    typeof value.verifiable === "boolean" &&
    Array.isArray(value.canvases) &&
    value.canvases.every((id: unknown) => typeof id === "string")
  );
}

/**
 * The person's database is authoritative for open canvases. A tab holds its
 * own liveness lock until it closes, even when hidden or suspended. Opening
 * takes a short shared gate, and maintenance takes that gate exclusively
 * from the presence check through the write. A durable fence orders a
 * fallback registration when that tab cannot acquire the shared gate.
 * Channel silence never proves a tab is dead.
 */
export function createCanvasPresence({
  db,
  locks,
  personId,
  announce,
}: {
  db: IDBDatabase;
  locks: LockManagerLike | null;
  personId: string;
  announce: (tabId: string, canvases: readonly string[]) => void;
}) {
  const tabId = crypto.randomUUID();
  const key = RECORD_PREFIX + tabId;
  const scope = encodeURIComponent(personId);
  const gate = `flow:canvas-presence:${scope}`;
  const livePrefix = `flow:canvas-tab:${scope}:`;
  const stop = new AbortController();
  const canvases = new Set<string>();
  let pending = Promise.resolve();
  let liveness: Promise<boolean> | undefined;
  let release: () => void = () => undefined;
  const lifetime = new Promise<void>((resolve) => {
    release = resolve;
  });
  let unsafe = false;
  let protecting = false;
  let recorded = false;
  let fallbackOpening: string | null = null;

  const withLiveness = (): Promise<boolean> => {
    if (locks === null || stop.signal.aborted) {
      return Promise.resolve(false);
    }
    liveness ??= new Promise<boolean>((resolve) => {
      const request = async () =>
        await locks.request(
          livePrefix + tabId,
          { ifAvailable: true },
          (lock) => {
            resolve(lock !== null);
            return lock === null ? undefined : lifetime;
          }
        );
      request().catch(() => resolve(false));
    });
    return liveness;
  };

  const publish = async (verifiable: boolean, fenceKey?: string) => {
    const value = { canvases: [...canvases], verifiable };
    const fence = await inSyncTransaction(db, [SYNC_META_STORE], async (tx) => {
      const store = tx.objectStore(SYNC_META_STORE);
      await promisifyRequest(store.put(value, key));
      return fenceKey === undefined
        ? undefined
        : await promisifyRequest<unknown>(store.get(fenceKey));
    });
    announce(tabId, value.canvases);
    return typeof fence === "string" ? fence : undefined;
  };

  const clearFence = (fenceKey: string, fence: string) =>
    inSyncTransaction(db, [SYNC_META_STORE], async (tx) => {
      const store = tx.objectStore(SYNC_META_STORE);
      if ((await promisifyRequest(store.get(fenceKey))) === fence) {
        await promisifyRequest(store.delete(fenceKey));
      }
    });

  const waitForMaintenance = async (fenceKey: string, fence: string) => {
    while (!stop.signal.aborted) {
      const store = db
        .transaction(SYNC_META_STORE)
        .objectStore(SYNC_META_STORE);
      if ((await promisifyRequest(store.get(fenceKey))) !== fence) {
        return;
      }
      const state = await locks?.query().catch(() => undefined);
      const held = state?.held;
      if (
        held === undefined ||
        held.some(({ name }) => name === undefined) ||
        !held.some(({ name }) => name === gate)
      ) {
        // Revoke this exact reservation. Its writes check the token in
        // their IDB transaction, so either its commit precedes the open
        // or it cannot modify the copy the editor loads.
        await clearFence(fenceKey, fence);
        return;
      }
      await new Promise<void>((resolve) =>
        setTimeout(resolve, FENCE_RECHECK_MS)
      );
    }
    stop.signal.throwIfAborted();
  };

  /**
   * A failed write under the gate retains its shared hold until close.
   * Other tabs can still register and edit, but cannot acquire maintenance
   * while the durable record might omit an open canvas.
   */
  const doRegistration = async <T>(
    update: (verifiable: boolean) => Promise<T>,
    fallback = () => update(false)
  ): Promise<T> => {
    if (locks === null) {
      return await fallback();
    }
    return await new Promise<T>((resolve, reject) => {
      let entered = false;
      const request = async () =>
        await locks.request(
          gate,
          { mode: "shared", signal: stop.signal },
          async (lock) => {
            entered = true;
            if (lock === null) {
              return await fallback();
            }
            const updateResult = update(await withLiveness());
            const finish = () => {
              if (unsafe && !protecting) {
                protecting = true;
                updateResult.then(resolve, reject);
                return lifetime;
              }
              return undefined;
            };
            await updateResult.then(finish, finish);
            return await updateResult;
          }
        );
      request().then(resolve, (error: unknown) => {
        if (entered || stop.signal.aborted) {
          reject(error);
        } else {
          fallback().then(resolve, reject);
        }
      });
    });
  };

  const serialize = <T>(task: () => Promise<T>): Promise<T> => {
    const next = pending.then(task);
    pending = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  };

  const record = async (verifiable: boolean) => {
    try {
      await publish(verifiable);
      recorded = true;
    } catch (error) {
      unsafe = true;
      console.warn("flow: canvas presence could not be recorded", error);
    }
  };

  const otherTabMayBeOpen = async (canvasId: string): Promise<boolean> => {
    if (
      locks === null ||
      unsafe ||
      stop.signal.aborted ||
      fallbackOpening === canvasId
    ) {
      return true;
    }
    try {
      const { held } = await locks.query();
      if (held === undefined || held.some(({ name }) => name === undefined)) {
        return true;
      }
      const live = new Set(
        held.flatMap(({ name }) =>
          name?.startsWith(livePrefix) ? [name.slice(livePrefix.length)] : []
        )
      );
      return await inSyncTransaction(db, [SYNC_META_STORE], async (tx) => {
        const store = tx.objectStore(SYNC_META_STORE);
        const keys = await promisifyRequest(store.getAllKeys());
        let blocked = false;
        for (const recordKey of keys) {
          if (
            typeof recordKey !== "string" ||
            !recordKey.startsWith(RECORD_PREFIX)
          ) {
            continue;
          }
          const id = recordKey.slice(RECORD_PREFIX.length);
          const value: unknown = await promisifyRequest(store.get(recordKey));
          if (!isPresenceRecord(value)) {
            blocked = true;
            continue;
          }
          if (!live.delete(id) && value.verifiable) {
            await promisifyRequest(store.delete(recordKey));
          } else if (id !== tabId && value.canvases.includes(canvasId)) {
            blocked = true;
          }
        }
        live.delete(tabId);
        // A liveness hold with no readable record is ambiguous.
        return blocked || live.size > 0;
      });
    } catch (error) {
      console.warn("flow: canvas presence could not be checked", error);
      return true;
    }
  };

  const withMaintenance: CanvasMaintenance = async (canvasId, task) => {
    const result = await withWebLockIfFree(locks, gate, async () => {
      if (unsafe || stop.signal.aborted) {
        return { ran: false } satisfies { ran: false };
      }
      const fence = crypto.randomUUID();
      const fenceKey = MAINTENANCE_PREFIX + canvasId;
      try {
        await inSyncTransaction(db, [SYNC_META_STORE], async (tx) => {
          await promisifyRequest(
            tx.objectStore(SYNC_META_STORE).put(fence, fenceKey)
          );
        });
      } catch (error) {
        console.warn("flow: canvas maintenance could not be reserved", error);
        return { ran: false } satisfies { ran: false };
      }
      try {
        if (await otherTabMayBeOpen(canvasId)) {
          return { ran: false } satisfies { ran: false };
        }
        const check: CheckCanvasMaintenance = async (tx) => {
          const active: unknown = await promisifyRequest(
            tx.objectStore(SYNC_META_STORE).get(fenceKey)
          );
          if (active !== fence) {
            throw new CanvasMaintenanceLostError();
          }
        };
        return { ran: true, value: await task(check) } satisfies {
          ran: true;
          value: unknown;
        };
      } catch (error) {
        if (error instanceof CanvasMaintenanceLostError) {
          return { ran: false } satisfies { ran: false };
        }
        throw error;
      } finally {
        await clearFence(fenceKey, fence).catch((error: unknown) => {
          console.warn(
            "flow: the canvas maintenance fence could not be cleared",
            error
          );
        });
      }
    });
    return result.ran ? result.value : result;
  };

  const openElsewhere = async (canvasId: string) => {
    const result = await withWebLockIfFree(locks, gate, () =>
      otherTabMayBeOpen(canvasId)
    );
    return !result.ran || result.value;
  };

  const openWithoutGate = async <T>(
    canvasId: string,
    task: () => Promise<T>,
    isOpen: () => boolean
  ): Promise<T> => {
    stop.signal.throwIfAborted();
    const added = !canvases.has(canvasId);
    canvases.add(canvasId);
    fallbackOpening = canvasId;
    try {
      // Register before reading. A maintenance task that has already passed
      // its scan owns the observed fence, so load only once it has finished.
      // Later tasks see this record and cannot invalidate the loaded copy.
      const fenceKey = MAINTENANCE_PREFIX + canvasId;
      const fence = await publish(false, fenceKey);
      recorded = true;
      if (fence !== undefined) {
        await waitForMaintenance(fenceKey, fence);
      }
      stop.signal.throwIfAborted();
      return await task();
    } finally {
      fallbackOpening = null;
      if (
        added &&
        !isOpen() &&
        canvases.delete(canvasId) &&
        recorded &&
        !stop.signal.aborted
      ) {
        await record(false);
      }
    }
  };

  return {
    open: <T>(
      canvasId: string,
      task: () => Promise<T>,
      isOpen: () => boolean
    ) =>
      serialize(() =>
        doRegistration(
          async (verifiable) => {
            stop.signal.throwIfAborted();
            try {
              return await task();
            } finally {
              const added = isOpen() && !canvases.has(canvasId);
              if (added) {
                canvases.add(canvasId);
              }
              if (
                (added || (verifiable && !recorded)) &&
                !stop.signal.aborted
              ) {
                await record(verifiable);
              }
            }
          },
          () => openWithoutGate(canvasId, task, isOpen)
        )
      ),
    forget: (canvasId: string, isOpen: () => boolean) =>
      serialize(() =>
        doRegistration(async (verifiable) => {
          if (!(stop.signal.aborted || isOpen()) && canvases.delete(canvasId)) {
            await record(verifiable);
          }
        })
      ).catch(() => undefined),
    withMaintenance,
    openElsewhere,
    close: () => {
      if (stop.signal.aborted) {
        return;
      }
      stop.abort();
      if (recorded || canvases.size > 0) {
        // Queue the deletion before this tab closes its database connection.
        // An interrupted close still leaves a record maintenance can inspect.
        inSyncTransaction(db, [SYNC_META_STORE], async (tx) => {
          await promisifyRequest(tx.objectStore(SYNC_META_STORE).delete(key));
        }).catch(() => undefined);
      }
      release();
    },
  };
}
