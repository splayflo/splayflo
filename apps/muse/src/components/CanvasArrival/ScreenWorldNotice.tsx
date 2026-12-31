import { useStore } from "@nanostores/react";
import type { SyncHandle } from "@splayflo/flow";
import { Button, toast } from "@splayflo/uikit";
import { USE_THIS_SERVER_LABEL } from "./constants";
import { switchToServerWorld } from "./switchToServerWorld";
import { worldMismatchNotice } from "./worldMismatchNotice";

/**
 * §1's world notice inside the waiting and "not arrived" screens (§8,
 * "Waiting, and offline"): its line, and "Use this server" for a server in
 * a local world. Nothing while the worlds match.
 */
export function ScreenWorldNotice({
  sync,
}: {
  sync: Pick<SyncHandle, "$status" | "useServerWorld">;
}) {
  const { world } = useStore(sync.$status);
  const notice = worldMismatchNotice(world);
  if (notice === null) {
    return null;
  }
  return (
    <>
      <p className="text-muted-foreground text-sm">{notice.text}</p>
      {notice.offersUseServer ? (
        <Button
          onClick={() => switchToServerWorld(sync, toast.error)}
          type="button"
          variant="outline"
        >
          {USE_THIS_SERVER_LABEL}
        </Button>
      ) : null}
    </>
  );
}
