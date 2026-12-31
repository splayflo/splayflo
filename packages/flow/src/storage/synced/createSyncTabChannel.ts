import { isRecord } from "@/utils/isRecord";
import { SYNC_TAB_CHANNEL_PREFIX } from "./constants";
import type {
  SyncTabCanvasPresence,
  SyncTabChannel,
  SyncTabChannelOptions,
  SyncTabGenerationSettled,
  SyncTabGenerationStop,
  SyncTabSignOut,
  SyncTabSignOutType,
  SyncTabUpdate,
} from "./types";

/** A relayed update as this tab posts it; anything else on the channel (a sign-out message) is not one. */
function isSyncTabUpdate(data: unknown): data is SyncTabUpdate {
  return (
    isRecord(data) &&
    data.type === "update" &&
    typeof data.docId === "string" &&
    data.update instanceof Uint8Array
  );
}

/** A sign-out message as a tab posts it (sync spec §12): `{ type }`, the type one of the two. */
function isSyncTabSignOut(data: unknown): data is SyncTabSignOut {
  return (
    isRecord(data) &&
    (data.type === "signing-out" || data.type === "sign-out-canceled")
  );
}

function isSyncTabGenerationStop(data: unknown): data is SyncTabGenerationStop {
  return (
    isRecord(data) &&
    data.type === "generation-stop" &&
    typeof data.world === "string" &&
    typeof data.batchId === "string"
  );
}

/**
 * One tab's end of its person's BroadcastChannel `flow:sync:<personId>`
 * (sync spec §7, "Tabs of one browser"; §12, "Sign-out"): every update the
 * tab wrote as an `l:` or `x:` row goes to the person's other tabs once the
 * row commits, and each update they relay reaches `onUpdate`'s listeners. A
 * relay posts `{ type: "update", docId, update }` with the bytes copied into
 * their own buffer, since a structured clone carries a view's whole buffer.
 * A sign-out posts `{ type: "signing-out" }` or `{ type:
 * "sign-out-canceled" }`, which reach `onSignOut`'s listeners. A committed
 * generation Stop also tells the person's other tabs to cancel preparations
 * for the same world and batch. Malformed messages are ignored.
 * `close()` shuts the channel down in both directions.
 */
export function createSyncTabChannel({
  channel,
  personId,
}: SyncTabChannelOptions): SyncTabChannel {
  const port = channel(`${SYNC_TAB_CHANNEL_PREFIX}${personId}`);
  const listeners = new Set<(docId: string, update: Uint8Array) => void>();
  const signOutListeners = new Set<(type: SyncTabSignOutType) => void>();
  const generationStopListeners = new Set<
    (world: string, batchId: string) => void
  >();
  const generationSettledListeners = new Set<(world: string) => void>();
  let closed = false;

  port.addEventListener("message", ({ data }) => {
    if (isSyncTabSignOut(data)) {
      for (const listener of signOutListeners) {
        listener(data.type);
      }
      return;
    }
    if (isSyncTabGenerationStop(data)) {
      for (const listener of generationStopListeners) {
        listener(data.world, data.batchId);
      }
      return;
    }
    if (
      isRecord(data) &&
      data.type === "generation-settled" &&
      typeof data.world === "string"
    ) {
      for (const listener of generationSettledListeners) {
        listener(data.world);
      }
      return;
    }
    if (!isSyncTabUpdate(data)) {
      return;
    }
    for (const listener of listeners) {
      listener(data.docId, data.update);
    }
  });

  return {
    relay(docId, update) {
      if (closed) {
        return;
      }
      port.postMessage({
        type: "update",
        docId,
        update: update.slice(),
      } satisfies SyncTabUpdate);
    },
    onUpdate(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    postSignOut(type) {
      if (closed) {
        return;
      }
      port.postMessage({ type } satisfies SyncTabSignOut);
    },
    onSignOut(listener) {
      signOutListeners.add(listener);
      return () => {
        signOutListeners.delete(listener);
      };
    },
    postGenerationStop(world, batchId) {
      if (!closed) {
        port.postMessage({
          type: "generation-stop",
          world,
          batchId,
        } satisfies SyncTabGenerationStop);
      }
    },
    onGenerationStop(listener) {
      generationStopListeners.add(listener);
      return () => {
        generationStopListeners.delete(listener);
      };
    },
    postCanvasPresence(tabId, canvases) {
      if (!closed) {
        port.postMessage({
          type: "canvas-presence",
          tabId,
          canvases,
        } satisfies SyncTabCanvasPresence);
      }
    },
    postGenerationSettled(world) {
      if (!closed) {
        port.postMessage({
          type: "generation-settled",
          world,
        } satisfies SyncTabGenerationSettled);
      }
    },
    onGenerationSettled(listener) {
      generationSettledListeners.add(listener);
      return () => {
        generationSettledListeners.delete(listener);
      };
    },
    close() {
      closed = true;
      port.close();
    },
  };
}
