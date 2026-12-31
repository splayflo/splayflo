import {
  type SyncedFlowStorage,
  SyncOfflineError,
  SyncRemoteError,
} from "@splayflo/flow";
import type { VersionSide } from "@splayflo/sync";
import { CANVAS_DELETED_TEXT } from "@/canvasRoutes/constants";
import {
  RESTORE_FAILED_TEXT,
  RESTORE_NEEDS_CONNECTION_TEXT,
} from "@/canvasVersions/constants";
import type { RestoreNotices } from "@/canvasVersions/types";
import { SAVE_WAIT_MS } from "@/session/constants";
import { idleWithin } from "@/session/idleWithin";
import {
  RESTORE_NOT_SAVED_TEXT,
  RESTORE_NOT_SENT_TEXT,
  RESTORE_SEND_WAIT_MS,
  RUNS_IN_PROGRESS_TEXT,
  VERSION_GONE_TEXT,
} from "./constants";
import type { RestoreResult } from "./types";

const refused = (text: string): RestoreResult => ({ kind: "refused", text });

/** The words for a rejected `restoreVersion` (versions spec §8, "Restore"). */
function refusalText(error: unknown): string {
  if (error instanceof SyncOfflineError) {
    return RESTORE_NEEDS_CONNECTION_TEXT;
  }
  if (error instanceof SyncRemoteError) {
    if (error.kind === "not-found") {
      return VERSION_GONE_TEXT;
    }
    if (error.kind === "conflict" && error.code === "runs_in_progress") {
      return RUNS_IN_PROGRESS_TEXT;
    }
    if (error.kind === "conflict" && error.code === "deleted") {
      return CANVAS_DELETED_TEXT;
    }
    if (error.kind === "conflict" && error.code === "audience_changed") {
      return "Agent access changed. Reopen Restore and review the current connections.";
    }
  }
  // Anything else, a world mismatch and a lost answer included.
  return RESTORE_FAILED_TEXT;
}

/**
 * The panel's restore of one side of a version (versions spec §8,
 * "Restore"). Offline it refuses at once (settlement 16). Then it makes the
 * pending saves (at most `SAVE_WAIT_MS`) and sends the canvas's unsent
 * changes (`sendCanvas`, `RESTORE_SEND_WAIT_MS`), so the restore's own
 * version holds them. Only then does the restore leave: `notices.begin`
 * holds this tab's restored-elsewhere notices for the canvas, and every end
 * of the request reports to them, `answered` on success and `failed` on any
 * rejection, so no hold outlives its restore. It never rejects: every
 * failure answers the words its toast shows.
 */
export async function runRestore(
  deps: {
    storage: SyncedFlowStorage;
    canvasId: string;
    notices: RestoreNotices;
    isOnline: () => boolean;
  },
  request: { versionId: string; side: VersionSide; audienceRevision?: number }
): Promise<RestoreResult> {
  const { storage, canvasId, notices } = deps;
  if (!deps.isOnline()) {
    return refused(RESTORE_NEEDS_CONNECTION_TEXT);
  }
  const saved = await idleWithin(() => storage.idle(), SAVE_WAIT_MS);
  if (saved.failed) {
    return refused(RESTORE_NOT_SAVED_TEXT);
  }
  try {
    if (!(await storage.sync.sendCanvas(canvasId, RESTORE_SEND_WAIT_MS))) {
      return refused(RESTORE_NOT_SENT_TEXT);
    }
  } catch (error) {
    console.warn("muse: the restore's send failed", error);
    return refused(RESTORE_FAILED_TEXT);
  }
  notices.begin(canvasId);
  let answer: { restoredAt: number | null };
  try {
    answer = await storage.sync.restoreVersion({
      canvasId,
      ...request,
    });
  } catch (error) {
    notices.failed(canvasId);
    if (!(error instanceof SyncOfflineError)) {
      console.warn("muse: the restore failed", error);
    }
    return refused(refusalText(error));
  }
  notices.answered(canvasId, answer.restoredAt);
  return { kind: "restored", historiesOnly: answer.restoredAt === null };
}
