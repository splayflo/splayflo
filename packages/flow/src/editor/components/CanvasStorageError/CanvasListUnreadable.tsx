import { Button } from "@splayflo/uikit";
import * as React from "react";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { errorText } from "@/utils/errorText";
import {
  LIST_UNREADABLE_BODY,
  LIST_UNREADABLE_TITLE,
  REBUILD_FAILED_TEXT,
  REBUILD_LIST_LABEL,
} from "./constants";
import { StorageErrorCard } from "./StorageErrorCard";

type CanvasListUnreadableProps = {
  /** Why storage could not read the list. */
  reason: string;
  /** Called once the list is rebuilt; the route loads again. */
  onRebuilt?: () => void | Promise<void>;
};

/**
 * Shown instead of a canvas when the canvas list cannot be read (D12).
 * Nothing writes over the list until the person rebuilds it.
 */
export function CanvasListUnreadable({
  reason,
  onRebuilt,
}: CanvasListUnreadableProps) {
  const storage = useFlowStorage();
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);

  const rebuild = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await storage.canvases.rebuildList();
      await onRebuilt?.();
    } catch (error) {
      console.warn("flow: the canvas list could not be rebuilt", error);
      setFailure(`${REBUILD_FAILED_TEXT} ${errorText(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <StorageErrorCard title={LIST_UNREADABLE_TITLE}>
      <p className="text-foreground text-sm">
        {onRebuilt === undefined
          ? "Reconnect to recover the canvas list."
          : LIST_UNREADABLE_BODY}
      </p>
      <p className="text-muted-foreground text-xs">{reason}</p>
      {failure === null ? null : (
        <p className="text-destructive text-sm" role="alert">
          {failure}
        </p>
      )}
      {onRebuilt === undefined ? null : (
        <Button disabled={busy} onClick={() => rebuild()} type="button">
          {REBUILD_LIST_LABEL}
        </Button>
      )}
    </StorageErrorCard>
  );
}
