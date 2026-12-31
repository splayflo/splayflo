import { isRecord } from "@splayflo/flow";
import type { RestoreAsNewReply } from "@splayflo/sync";

/** The body `POST /api/muse/sync/versions/restore-as-new` answers 200: the new canvas's id and list name. */
export function isRestoreAsNewReply(
  payload: unknown
): payload is RestoreAsNewReply {
  return (
    isRecord(payload) &&
    typeof payload.canvasId === "string" &&
    payload.canvasId !== "" &&
    typeof payload.name === "string"
  );
}
