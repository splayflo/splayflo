import type { VersionsSaved, VersionsSavedListeners } from "./types";

/** Calls `listener`; one that throws is logged. */
function tell(listener: (saved: VersionsSaved) => void, saved: VersionsSaved) {
  try {
    listener(saved);
  } catch (error) {
    console.warn("flow: a versions-saved listener threw", error);
  }
}

/**
 * The listeners of `onVersionsSaved` (versions spec §7, the handle): each
 * answer goes to every listener; an answer that no listener takes (a page
 * with no canvas route yet) is kept, and the first listener to subscribe is
 * given every kept answer, in order, as it subscribes.
 */
export function createVersionsSavedListeners(): VersionsSavedListeners {
  const listeners = new Set<(saved: VersionsSaved) => void>();
  const kept: VersionsSaved[] = [];
  return {
    emit: (saved) => {
      if (listeners.size === 0) {
        kept.push(saved);
        return;
      }
      for (const listener of [...listeners]) {
        tell(listener, saved);
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      for (const saved of kept.splice(0)) {
        tell(listener, saved);
      }
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
