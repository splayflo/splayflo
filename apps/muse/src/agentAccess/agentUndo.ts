import { type SyncedFlowStorage, SyncRemoteError } from "@splayflo/flow";
import type { AgentOwnerApi } from "./createAgentOwnerApi";
import {
  type AgentCanvasFlushStorage,
  flushAgentCanvas,
} from "./flushAgentCanvas";
import type { AgentCard, AgentOutcome } from "./types";

type UndoTarget = { changeId: string; removing: readonly AgentCard[] };
export type AgentUndoStorage = AgentCanvasFlushStorage & {
  canvases: Pick<
    SyncedFlowStorage["canvases"],
    "reserveRemoteNodeRemoval" | "resumeRemoteNodeRemoval"
  >;
};

type PendingUndo = {
  entry: UndoTarget;
  release?: () => Promise<void>;
  busy: boolean;
};

const pending = new Map<string, PendingUndo>();

export function pendingAgentUndo(scope: string): UndoTarget | null {
  return pending.get(scope)?.entry ?? null;
}

export async function recoverAgentUndo(
  scope: string,
  canvasId: string,
  storeId: string | null,
  storage: Pick<AgentUndoStorage, "canvases">
): Promise<UndoTarget | null> {
  const cached = pendingAgentUndo(scope);
  if (cached !== null || storeId === null) {
    return cached;
  }
  const recovered = await storage.canvases.resumeRemoteNodeRemoval?.(
    canvasId,
    storeId
  );
  if (recovered == null) {
    return null;
  }
  const { release, ...entry } = recovered;
  pending.set(scope, { entry, release, busy: false });
  return entry;
}

/**
 * An unresolved Undo owns its local reservation until the same change ID is
 * confirmed by Activity or replayed. Opening or closing a panel is independent.
 */
export async function settleAgentUndo({
  api,
  canvasId,
  storage,
  storeId,
  scope,
  entry,
  isOnline,
  replay,
  observedUndone = false,
}: {
  api: Pick<AgentOwnerApi, "undo" | "activityEntry">;
  canvasId: string;
  storage: AgentUndoStorage;
  storeId: string | null;
  scope: string;
  entry: UndoTarget;
  isOnline: () => boolean;
  replay: boolean;
  /** Latest authenticated Activity read already confirmed this same change ID. */
  observedUndone?: boolean;
}): Promise<AgentOutcome<true>> {
  const cached = pending.get(scope);
  if (
    cached?.busy ||
    (cached !== undefined && cached.entry.changeId !== entry.changeId)
  ) {
    return { kind: "ambiguous" };
  }
  if (!(isOnline() || (cached !== undefined && observedUndone))) {
    return cached === undefined
      ? { kind: "refused", code: "offline" }
      : { kind: "ambiguous" };
  }
  const operation = cached ?? { entry, busy: false };
  operation.busy = true;
  pending.set(scope, operation);
  const finish = async (
    result: Exclude<AgentOutcome<true>, { kind: "ambiguous" }>
  ) => {
    try {
      await operation.release?.();
    } catch {
      // The guard releases its liveness lock even if removing the local
      // reservation row fails. The next local check can reconcile that row.
    } finally {
      pending.delete(scope);
    }
    return result;
  };
  const committed = async () => {
    const listed = await api.activityEntry(canvasId, operation.entry.changeId);
    return listed.kind === "ok" && listed.value.undoState === "undone";
  };
  try {
    if (cached !== undefined) {
      if (observedUndone || (await committed())) {
        return await finish({ kind: "ok", value: true });
      }
      if (!replay) {
        return { kind: "ambiguous" };
      }
    } else {
      const failure = await flushAgentCanvas(storage, canvasId, isOnline);
      if (failure !== null) {
        return await finish({ kind: "refused", code: failure });
      }
      if (entry.removing.length > 0) {
        const reserve = storage.canvases.reserveRemoteNodeRemoval;
        if (reserve === undefined || storeId === null) {
          return await finish({
            kind: "refused",
            code: "local_guard_unavailable",
          });
        }
        try {
          operation.release = await reserve(canvasId, entry.removing, {
            changeId: entry.changeId,
            storeId,
          });
        } catch (error) {
          return await finish({
            kind: "refused",
            code:
              error instanceof SyncRemoteError && error.code !== null
                ? error.code
                : "local_guard_unavailable",
          });
        }
      }
    }
    const { changeId, removing } = operation.entry;
    const result = await api.undo(canvasId, changeId, removing);
    if (
      result.kind === "ok" ||
      (result.kind === "refused" &&
        (cached === undefined || result.code !== "sign_in"))
    ) {
      return await finish(result);
    }
    return (await committed())
      ? await finish({ kind: "ok", value: true })
      : { kind: "ambiguous" };
  } catch {
    return { kind: "ambiguous" };
  } finally {
    operation.busy = false;
  }
}
