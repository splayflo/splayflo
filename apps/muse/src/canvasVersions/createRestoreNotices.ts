import type { RestoreNotices } from "./types";

/** One canvas's part of the hold. */
type CanvasNotices = {
  /** This tab's restores of the canvas still in flight. */
  inFlight: number;
  /** The `restoredAt` of each notice held while a restore was in flight. */
  held: number[];
  /** Every `restoredAt` a restore of this tab answered, kept for the page. */
  answered: Set<number>;
};

/**
 * The restored-elsewhere toast's hold (versions spec §8, "After a restore
 * from elsewhere"): `show` raises the toast. While a restore of a canvas is
 * in flight in this tab, that canvas's notices are held, since the stream's
 * update can arrive before the HTTP answer. A notice carrying a `restoredAt`
 * one of this tab's restores answered is dropped whenever it arrives, before
 * the answer or after it: the stream and the request travel on separate
 * connections. When the last restore in flight ends, what is still held
 * shows as one toast: after a failure, the restore may have committed with
 * its answer lost; after a success, it is a restore from another device at
 * the same moment. A notice with no restore in flight shows at once.
 */
export function createRestoreNotices(show: () => void): RestoreNotices {
  const canvases = new Map<string, CanvasNotices>();

  const of = (canvasId: string): CanvasNotices => {
    const existing = canvases.get(canvasId);
    if (existing !== undefined) {
      return existing;
    }
    const made: CanvasNotices = { inFlight: 0, held: [], answered: new Set() };
    canvases.set(canvasId, made);
    return made;
  };

  const ended = (notices: CanvasNotices) => {
    notices.inFlight = Math.max(0, notices.inFlight - 1);
    if (notices.inFlight > 0) {
      return;
    }
    const released = notices.held.filter(
      (restoredAt) => !notices.answered.has(restoredAt)
    );
    notices.held = [];
    if (released.length > 0) {
      show();
    }
  };

  return {
    begin: (canvasId) => {
      of(canvasId).inFlight += 1;
    },
    answered: (canvasId, restoredAt) => {
      const notices = of(canvasId);
      if (restoredAt !== null) {
        notices.answered.add(restoredAt);
      }
      ended(notices);
    },
    failed: (canvasId) => {
      ended(of(canvasId));
    },
    notice: (canvasId, restoredAt) => {
      const notices = of(canvasId);
      if (notices.answered.has(restoredAt)) {
        return;
      }
      if (notices.inFlight > 0) {
        notices.held.push(restoredAt);
        return;
      }
      show();
    },
  };
}
