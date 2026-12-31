import type { AppDatabase } from "@/core/db/types";
import type { EventHub } from "@/domains/muse/events/createEventHub";
import type { SyncDeps } from "@/domains/muse/sync/types";
import { createAgentAccess } from "./createAgentAccess";
import { createAgentEdits } from "./createAgentEdits";
import type { AgentOwnerRouteDeps } from "./createAgentOwnerRoutes";
import { createCanvasEnrollment } from "./createCanvasEnrollment";
import { createCanvasReplacement } from "./createCanvasReplacement";
import { createChatTurnStore } from "./createChatTurnStore";
import { createOwnerPromptRecovery } from "./recovery/createOwnerPromptRecovery";
import type { AgentAnnouncer, AgentSharingSetup } from "./types";

/** Mounts the owner workflow over the same store and stream as native sync. */
export function createAgentOwnerRuntime(deps: {
  db: AppDatabase;
  sync: SyncDeps;
  now: () => number;
  announce: AgentAnnouncer;
  announceActivity: EventHub["announceAgentActivity"];
  setup: AgentSharingSetup;
  editEnabled: boolean;
}): AgentOwnerRouteDeps {
  const { db, sync, now, announce, announceActivity, editEnabled, setup } =
    deps;
  const access = createAgentAccess({
    db,
    core: sync.core,
    now,
    editEnabled,
    setup,
    expectedStoreId: sync.storeId,
    announce,
  });
  const turns = createChatTurnStore(
    db,
    sync.storeId,
    (personId, canvasId, nodeId) =>
      access.withOwner(personId, canvasId, (tx) =>
        tx.readHistory("chat", nodeId)
      )
  );
  turns.recover();
  return {
    access,
    edits: createAgentEdits({
      turns,
      db,
      access,
      world: sync.world,
      now,
      announce,
      announceActivity,
    }),
    enroll: createCanvasEnrollment({ access, now }),
    replacement: createCanvasReplacement({
      db,
      access,
      now,
      announce,
      world: sync.world,
    }),
    storeId: sync.storeId,
    origin:
      setup.endpoint === undefined ? undefined : new URL(setup.endpoint).origin,
    recovery: createOwnerPromptRecovery({ db, access, now, announce }),
  };
}
