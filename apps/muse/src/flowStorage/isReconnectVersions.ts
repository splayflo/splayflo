import { isRecord } from "@splayflo/flow";
import type { ReconnectVersions } from "@splayflo/sync";

function isCanvasReconnects(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.canvasId === "string" &&
    value.canvasId !== "" &&
    Array.isArray(value.reconnectIds) &&
    value.reconnectIds.every((id) => typeof id === "string")
  );
}

/** The body `POST /api/muse/sync/versions/reconnect` answers 200: the live canvases and the deleted ones the reconnects saved a version of. */
export function isReconnectVersions(
  payload: unknown
): payload is ReconnectVersions {
  return (
    isRecord(payload) &&
    Array.isArray(payload.canvases) &&
    payload.canvases.every(isCanvasReconnects) &&
    Array.isArray(payload.deleted) &&
    payload.deleted.every(isCanvasReconnects)
  );
}
