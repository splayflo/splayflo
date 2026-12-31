import type { SyncHandle } from "@splayflo/flow";
import { Button } from "@splayflo/uikit";
import { SessionCard } from "@/components/Session/SessionCard";
import { NOT_ARRIVED_TEXT, RETRY_LABEL } from "./constants";
import { ScreenWorldNotice } from "./ScreenWorldNotice";

/**
 * The index route while the account's canvas list has not arrived, or
 * arrived empty from this device's copy (sync spec §12): nothing is
 * created, and Retry runs the route again.
 */
export function NotArrivedScreen({
  sync,
  localOnly,
  onRetry,
}: {
  sync: Pick<SyncHandle, "$status" | "useServerWorld">;
  localOnly?: true;
  onRetry: () => void;
}) {
  return (
    <div className="grid h-full w-full place-items-center p-4">
      <SessionCard>
        <output className="text-foreground text-sm">{NOT_ARRIVED_TEXT}</output>
        {localOnly ? null : <ScreenWorldNotice sync={sync} />}
        <Button onClick={onRetry} type="button">
          {RETRY_LABEL}
        </Button>
      </SessionCard>
    </div>
  );
}
