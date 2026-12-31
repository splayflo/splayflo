import * as React from "react";
import { GESTURE_ID_PREFIX } from "@/components/Compositor/constants";
import type { CompositionAction } from "@/components/Compositor/types";
import { mintId } from "@/components/Compositor/utils/mintId";

/**
 * One gesture id per slider press or field focus. `finish` repeats the last
 * change with `final: true` so the owner can close the undo step; a press or
 * focus that changed nothing sends nothing.
 */
export function useGestureSender(send: (action: CompositionAction) => void) {
  const idRef = React.useRef<string | null>(null);
  const lastRef = React.useRef<CompositionAction | null>(null);

  const change = React.useCallback(
    (action: CompositionAction) => {
      if (idRef.current === null) {
        idRef.current = mintId(GESTURE_ID_PREFIX);
      }
      lastRef.current = action;
      send({ ...action, gesture: { id: idRef.current, final: false } });
    },
    [send]
  );

  const finish = React.useCallback(() => {
    const id = idRef.current;
    const last = lastRef.current;
    idRef.current = null;
    lastRef.current = null;
    if (id !== null && last !== null) {
      send({ ...last, gesture: { id, final: true } });
    }
  }, [send]);

  return { change, finish };
}
