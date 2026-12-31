import type { SyncedFlowStorage } from "@splayflo/flow";
import { RESTORE_SEND_WAIT_MS } from "@/canvasVersions/VersionsPanel/constants";
import { SAVE_WAIT_MS } from "@/session/constants";
import { idleWithin } from "@/session/idleWithin";

type FlushFailure = "offline" | "unsaved" | "waiting" | "sync_unavailable";

export type AgentCanvasFlushStorage = Pick<SyncedFlowStorage, "idle"> & {
  sync: Pick<SyncedFlowStorage["sync"], "sendCanvas">;
};

export async function flushAgentCanvas(
  storage: AgentCanvasFlushStorage,
  canvasId: string,
  isOnline: () => boolean,
  options?: { includeListing?: boolean }
): Promise<FlushFailure | null> {
  if (!isOnline()) {
    return "offline";
  }
  if ((await idleWithin(() => storage.idle(), SAVE_WAIT_MS)).failed) {
    return "unsaved";
  }
  try {
    if (
      !(await storage.sync.sendCanvas(canvasId, RESTORE_SEND_WAIT_MS, options))
    ) {
      return isOnline() ? "waiting" : "offline";
    }
    return null;
  } catch {
    return "sync_unavailable";
  }
}
