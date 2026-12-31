import { isRecord } from "@splayflo/flow";
import {
  type DeletedCanvasEntry,
  type DeletedVersionsReply,
  normalizeDeviceLabel,
} from "@splayflo/sync";
import { isWholeNumber } from "./isWholeNumber";

type DeletionEntry = DeletedCanvasEntry["versions"][number];

function readDeletion(value: unknown): DeletionEntry | null {
  if (
    !isRecord(value) ||
    typeof value.device !== "string" ||
    !isWholeNumber(value.createdAt)
  ) {
    return null;
  }
  const { deletedBy } = value;
  if (
    deletedBy !== "device" &&
    deletedBy !== "elsewhere" &&
    deletedBy !== null
  ) {
    return null;
  }
  return {
    deletedBy,
    device: normalizeDeviceLabel(value.device),
    createdAt: value.createdAt,
  };
}

function readCanvas(value: unknown): DeletedCanvasEntry | null {
  if (
    !isRecord(value) ||
    typeof value.canvasId !== "string" ||
    value.canvasId === "" ||
    !(value.name === null || typeof value.name === "string") ||
    !isWholeNumber(value.createdAt) ||
    !Array.isArray(value.versions)
  ) {
    return null;
  }
  const versions: DeletionEntry[] = [];
  for (const deletion of value.versions) {
    const read = readDeletion(deletion);
    if (read === null) {
      return null;
    }
    versions.push(read);
  }
  return {
    canvasId: value.canvasId,
    name: value.name,
    createdAt: value.createdAt,
    versions,
  };
}

/**
 * The body `POST /api/muse/sync/versions/deleted` answers 200, read: each
 * deleted canvas with its listed deletion versions, or null when the body is
 * not one. A device label is any string, normalized as the server does
 * (`normalizeDeviceLabel`): an unknown one reads "Another device" and the
 * rest of the list stays.
 */
export function readDeletedVersionsReply(
  payload: unknown
): DeletedVersionsReply | null {
  if (!(isRecord(payload) && Array.isArray(payload.canvases))) {
    return null;
  }
  const canvases: DeletedCanvasEntry[] = [];
  for (const value of payload.canvases) {
    const canvas = readCanvas(value);
    if (canvas === null) {
      return null;
    }
    canvases.push(canvas);
  }
  return { canvases };
}
