import { isRecord } from "@splayflo/flow";
import type { RestoreReply } from "@splayflo/sync";
import { isWholeNumber } from "./isWholeNumber";

/** The body `POST /api/muse/sync/versions/restore` answers 200: when the canvas was restored and the update that carries it, each null when no canvas row was restored. */
export function isRestoreReply(payload: unknown): payload is RestoreReply {
  return (
    isRecord(payload) &&
    (payload.restoredAt === null || isWholeNumber(payload.restoredAt)) &&
    (payload.canvasUpdate === null || typeof payload.canvasUpdate === "string")
  );
}
