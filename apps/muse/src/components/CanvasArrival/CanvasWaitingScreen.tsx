import type { SyncHandle } from "@splayflo/flow";
import { Button } from "@splayflo/uikit";
import * as React from "react";
import { SessionCard } from "@/components/Session/SessionCard";
import { RETRY_LABEL, WAITING_FOR_CANVAS_TEXT } from "./constants";
import { ScreenWorldNotice } from "./ScreenWorldNotice";
import { watchCanvasArrival } from "./watchCanvasArrival";

/**
 * The canvas route while its canvas has not arrived on this device (sync
 * spec §12): it calls `onCheck` (the route's loader again) on every change
 * of the list, when the wait for this canvas answers `current`, and when the
 * catch-up turns `caughtUp`. The newest `onCheck` is called; a new one does
 * not start the watch again.
 */
export function CanvasWaitingScreen({
  sync,
  canvasId,
  onCheck,
  localOnly,
}: {
  sync: Pick<
    SyncHandle,
    "$status" | "useServerWorld" | "onListChange" | "whenCanvasCurrent"
  >;
  canvasId: string;
  onCheck: () => void;
  localOnly?: true;
}) {
  const checkRef = React.useRef(onCheck);
  checkRef.current = onCheck;

  React.useEffect(
    () =>
      localOnly
        ? undefined
        : watchCanvasArrival(sync, canvasId, () => checkRef.current()),
    [sync, canvasId, localOnly]
  );

  return (
    <div className="grid h-full w-full place-items-center p-4">
      <SessionCard>
        <output className="text-foreground text-sm">
          {WAITING_FOR_CANVAS_TEXT}
        </output>
        {localOnly ? (
          <Button onClick={onCheck} type="button">
            {RETRY_LABEL}
          </Button>
        ) : (
          <ScreenWorldNotice sync={sync} />
        )}
      </SessionCard>
    </div>
  );
}
