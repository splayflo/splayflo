import { Button } from "@splayflo/uikit";
import * as React from "react";
import {
  CANVAS_STILL_CLOSING_MESSAGE,
  CLOSE_WAIT_MS,
} from "@/editor/components/CanvasSwitcher/constants";
import { removeRefusalMessage } from "@/editor/components/CanvasSwitcher/removeRefusalMessage";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import type { CanvasListEntry } from "@/storage/types";
import { errorText } from "@/utils/errorText";
import { resolvesWithin } from "@/utils/resolvesWithin";
import {
  CANCEL_LABEL,
  CANVAS_UNREADABLE_BODY,
  CONFIRM_DELETE_LABEL,
  DELETE_CANVAS_LABEL,
  DELETE_FAILED_TEXT,
} from "./constants";
import { StorageErrorCard } from "./StorageErrorCard";

type CanvasUnreadableProps = {
  canvas: CanvasListEntry;
  /** Why storage could not read the canvas. */
  reason: string;
  /** Called once the canvas is deleted; the route opens another. */
  onDeleted?: () => void | Promise<void>;
};

/**
 * Shown instead of the editor when a listed canvas cannot be read (D12). No
 * editor mounts, so nothing writes it. The person opens another canvas from
 * the canvas tab, or deletes this one after a second confirm.
 */
export function CanvasUnreadable({
  canvas,
  reason,
  onDeleted,
}: CanvasUnreadableProps) {
  const storage = useFlowStorage();
  const [confirming, setConfirming] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);

  const remove = async () => {
    setFailure(null);
    try {
      // Never remove while this tab's session on the canvas is still
      // closing: its last writes would land after the removal (§6).
      const closed = await resolvesWithin(
        storage.canvases.whenClosed(canvas.id),
        CLOSE_WAIT_MS
      );
      if (!closed) {
        setFailure(CANVAS_STILL_CLOSING_MESSAGE);
        return;
      }
      const result = await storage.canvases.remove(canvas.id, {
        unreadable: true,
      });
      if (result.removed || result.reason === "not-found") {
        await onDeleted?.();
        return;
      }
      setFailure(removeRefusalMessage(result.reason));
    } catch (error) {
      console.warn("flow: the unreadable canvas could not be deleted", error);
      setFailure(`${DELETE_FAILED_TEXT} ${errorText(error)}`);
    }
  };

  return (
    <StorageErrorCard title={`“${canvas.name}” could not be read`}>
      <p className="text-foreground text-sm">
        {onDeleted === undefined
          ? "Open another canvas from the canvas tab."
          : CANVAS_UNREADABLE_BODY}
      </p>
      <p className="text-muted-foreground text-xs">{reason}</p>
      {failure === null ? null : (
        <p className="text-destructive text-sm" role="alert">
          {failure}
        </p>
      )}
      {onDeleted !== undefined &&
        (confirming ? (
          <div className="flex gap-2">
            <Button
              onClick={() => remove()}
              type="button"
              variant="destructive"
            >
              {CONFIRM_DELETE_LABEL}
            </Button>
            <Button
              onClick={() => setConfirming(false)}
              type="button"
              variant="outline"
            >
              {CANCEL_LABEL}
            </Button>
          </div>
        ) : (
          <Button
            onClick={() => setConfirming(true)}
            type="button"
            variant="outline"
          >
            {DELETE_CANVAS_LABEL}
          </Button>
        ))}
    </StorageErrorCard>
  );
}
