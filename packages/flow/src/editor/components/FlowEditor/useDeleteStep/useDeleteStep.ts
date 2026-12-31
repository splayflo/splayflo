import * as React from "react";
import { ALL_SCOPE } from "@/canvasHistory/scopePresets";
import type { CanvasHistory } from "@/canvasHistory/types";

/**
 * The undo step for a delete that React Flow itself applies.
 *
 * `onBeforeDelete` runs before the removal and `onDelete` after it, so a step
 * opened in the first and closed on return would diff against a canvas that
 * still holds the node — an empty patch, and no undo entry. The step's `fn`
 * hands back a promise that `close` resolves, so it stays open for exactly as
 * long as the removal takes and no longer.
 *
 * This covers every delete path React Flow drives on its own: the node and
 * frame close buttons, the edge delete button, and the slice. The keyboard
 * delete opens its own step first, and this one joins it.
 */
export function useDeleteStep(record: CanvasHistory["record"]): {
  open: (label: string) => void;
  close: () => void;
} {
  const pendingRef = React.useRef<(() => void) | null>(null);

  const close = React.useCallback(() => {
    const resolve = pendingRef.current;
    pendingRef.current = null;
    resolve?.();
  }, []);

  const open = React.useCallback(
    (label: string) => {
      // A delete that never reported back must not hold its step open: close
      // it here, so at most one is ever pending.
      close();
      record(
        label,
        () =>
          new Promise<void>((resolve) => {
            pendingRef.current = resolve;
          }),
        { scope: ALL_SCOPE }
      );
    },
    [close, record]
  );

  return { open, close };
}
