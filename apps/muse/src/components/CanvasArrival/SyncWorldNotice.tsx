import { useStore } from "@nanostores/react";
import type { SyncHandle } from "@splayflo/flow";
import { CanvasNotice, toast } from "@splayflo/uikit";
import { USE_THIS_SERVER_LABEL } from "./constants";
import { switchToServerWorld } from "./switchToServerWorld";
import { worldMismatchNotice } from "./worldMismatchNotice";

/**
 * §1's world notice over a canvas that keeps working from this device's
 * copy: "This browser's copy belongs to <world>; this server is <world>",
 * with "Use this server" for a server in a local world. The route places it
 * in UIKit's `CanvasNotices`.
 */
export function SyncWorldNotice({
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
    <CanvasNotice
      action={
        notice.offersUseServer
          ? {
              label: USE_THIS_SERVER_LABEL,
              onClick: () => switchToServerWorld(sync, toast.error),
            }
          : undefined
      }
    >
      {notice.text}
    </CanvasNotice>
  );
}
