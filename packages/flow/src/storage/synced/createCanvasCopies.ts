import type * as Y from "yjs";
import { SYNCED_FINGERPRINT } from "@/storage/constants";
import type { LeaseDocument } from "@/storage/types";
import { SYNC_LOAD_KEEP_MS } from "./constants";
import type { CanvasCopies, CanvasCopiesOptions } from "./types";

/** What every fingerprint the synced kind's `load` answers starts with. */
const LOAD_PREFIX = `${SYNCED_FINGERPRINT}:`;

type Kept = {
  /** The copy every load of it answered from. */
  doc: Y.Doc;
  /** Each load's copy and `loaded`, by the fingerprint that load answered. */
  loads: Map<string, LeaseDocument>;
  /** The last load's. */
  newest: LeaseDocument;
  /** A lease took it: its session closes it, not the wait. */
  taken: boolean;
  cancelWait: () => void;
};

/**
 * Which canvas copies a tab keeps open, and until when (sync spec §7, "The
 * live documents of a tab"): a copy `load` opened is closed
 * `SYNC_LOAD_KEEP_MS` after the last load of it unless a lease takes it,
 * and one a lease took is closed when that lease's session closes, so a
 * lease taken later with the old route data finds it gone (stale; the route
 * reloads). `close` closes the live copy (the caller's: the canvas and its
 * histories), once per copy; a session that took none still has its
 * histories' copies closed. `isOpen` and `whenClosed` answer for the sync
 * client's deletion handler.
 *
 * A lease takes the `loaded` of the load its fingerprint names: the route's,
 * which the editor's store was built from, whatever loads came before or
 * after it (the canvas switcher, an export), so the catch-up at attach
 * compares the document with the very snapshot the store holds (sync spec
 * §9). Every load's `loaded` is kept while the copy is: a take ends no load's
 * use (StrictMode's second mount takes the same one again), and loads are a
 * person's actions (an open, an export, the switcher's delete check), so a
 * copy holds a handful. A load's fingerprint (`SYNCED_FINGERPRINT:<n>`) no
 * load of the copy answered takes nothing, so the lease is stale at once and
 * the route reloads: that load's copy has closed (the keep timer, or the
 * session that took it) and the one kept is another load's, whose `loaded`
 * is not the snapshot the store was built from. Any other fingerprint (an
 * absent canvas's `ABSENT_FINGERPRINT`, which the route mounts with) takes
 * the newest load's: a stale lease would reload into the same answer, and an
 * absent canvas's store is empty, so its `loaded` plans nothing.
 */
export function createCanvasCopies({
  timers,
  close,
}: CanvasCopiesOptions): CanvasCopies & {
  discard: (canvasId: string) => void;
} {
  const kept = new Map<string, Kept>();
  const waiters = new Map<string, (() => void)[]>();

  const drop = (canvasId: string): void => {
    kept.delete(canvasId);
    const waiting = waiters.get(canvasId) ?? [];
    waiters.delete(canvasId);
    for (const resolve of waiting) {
      resolve();
    }
  };

  const wait = (canvasId: string, entry: Kept): (() => void) =>
    timers.start(() => {
      if (kept.get(canvasId) === entry) {
        drop(canvasId);
        close(canvasId, entry.doc);
      }
    }, SYNC_LOAD_KEEP_MS);

  return {
    loaded: (canvasId, fingerprint, document) => {
      const current = kept.get(canvasId);
      if (current !== undefined && current.doc === document.doc) {
        current.loads.set(fingerprint, document);
        current.newest = document;
        if (!current.taken) {
          current.cancelWait();
          current.cancelWait = wait(canvasId, current);
        }
        return;
      }
      current?.cancelWait();
      const entry: Kept = {
        doc: document.doc,
        loads: new Map([[fingerprint, document]]),
        newest: document,
        taken: false,
        cancelWait: () => undefined,
      };
      entry.cancelWait = wait(canvasId, entry);
      kept.set(canvasId, entry);
    },

    take: (canvasId, fingerprint) => {
      const entry = kept.get(canvasId);
      if (entry === undefined || entry.doc.isDestroyed) {
        return null;
      }
      const named = entry.loads.get(fingerprint);
      if (named === undefined && fingerprint.startsWith(LOAD_PREFIX)) {
        return null;
      }
      entry.taken = true;
      entry.cancelWait();
      return named ?? entry.newest;
    },

    closed: (canvasId, document) => {
      const entry = kept.get(canvasId);
      if (entry !== undefined && entry.doc === document?.doc) {
        entry.cancelWait();
        drop(canvasId);
      }
      close(canvasId, document?.doc ?? null);
    },

    isOpen: (canvasId) => kept.has(canvasId),

    whenClosed: (canvasId) =>
      kept.has(canvasId)
        ? new Promise<void>((resolve) => {
            waiters.set(canvasId, [...(waiters.get(canvasId) ?? []), resolve]);
          })
        : Promise.resolve(),

    discard: (canvasId) => {
      const entry = kept.get(canvasId);
      if (entry !== undefined && !entry.taken) {
        entry.cancelWait();
        drop(canvasId);
        close(canvasId, entry.doc);
      }
    },

    close: () => {
      for (const [canvasId, entry] of [...kept]) {
        entry.cancelWait();
        drop(canvasId);
      }
    },
  };
}
