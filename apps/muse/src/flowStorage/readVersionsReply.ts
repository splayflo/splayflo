import { isRecord } from "@splayflo/flow";
import {
  normalizeDeviceLabel,
  type VersionEntry,
  type VersionReason,
  type VersionSide,
  type VersionsReply,
} from "@splayflo/sync";
import { isWholeNumber } from "./isWholeNumber";

function readReason(value: unknown): VersionReason | null {
  return value === "reconnect" || value === "deletion" || value === "restore"
    ? value
    : null;
}

function readSide(value: unknown): VersionSide | null {
  return value === "before" || value === "copy" ? value : null;
}

/** A side of a version: null when no row holds it, else its card count (null when only histories changed). Undefined when malformed. */
function readCards(
  value: unknown
): { cards: number | null } | null | undefined {
  if (value === null) {
    return null;
  }
  if (isRecord(value) && value.cards === null) {
    return { cards: null };
  }
  if (isRecord(value) && isWholeNumber(value.cards)) {
    return { cards: value.cards };
  }
  return;
}

function readRestored(value: unknown): VersionEntry["restored"] | undefined {
  if (value === null) {
    return null;
  }
  if (!isRecord(value) || typeof value.device !== "string") {
    return;
  }
  const side = readSide(value.side);
  const reason = readReason(value.reason);
  if (side === null || reason === null) {
    return;
  }
  return { side, reason, device: normalizeDeviceLabel(value.device) };
}

function readEntry(value: unknown): VersionEntry | null {
  if (
    !isRecord(value) ||
    typeof value.versionId !== "string" ||
    value.versionId === "" ||
    typeof value.device !== "string" ||
    !isWholeNumber(value.createdAt)
  ) {
    return null;
  }
  const reason = readReason(value.reason);
  const before = readCards(value.before);
  const copy = readCards(value.copy);
  const restored = readRestored(value.restored);
  if (
    reason === null ||
    before === undefined ||
    copy === undefined ||
    restored === undefined
  ) {
    return null;
  }
  return {
    versionId: value.versionId,
    reason,
    device: normalizeDeviceLabel(value.device),
    createdAt: value.createdAt,
    before,
    copy,
    restored,
  };
}

/**
 * The body `POST /api/muse/sync/versions` answers 200, read: a list of
 * versions, or null when the body is not one (a field missing or of the wrong
 * kind). A device label is any string, normalized as the server does
 * (`normalizeDeviceLabel`): a label this build does not know, from a newer
 * server, reads "Another device" and the rest of the list stays. A
 * `restore` version naming nothing restored after it comes only from a
 * malformed row: it is left out and logged, and the rest of the list stays.
 */
export function readVersionsReply(payload: unknown): VersionsReply | null {
  if (!(isRecord(payload) && Array.isArray(payload.versions))) {
    return null;
  }
  const versions: VersionEntry[] = [];
  for (const value of payload.versions) {
    const entry = readEntry(value);
    if (entry === null) {
      return null;
    }
    if (entry.reason === "restore" && entry.restored === null) {
      // The server writes what every restore version restored; a row
      // without it is malformed, and the panel could not name its side.
      console.warn(
        `muse: version ${entry.versionId} is a restore that names nothing restored; left out`
      );
      continue;
    }
    versions.push(entry);
  }
  return { versions };
}
