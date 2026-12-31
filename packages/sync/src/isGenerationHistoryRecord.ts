import { SYNC_HISTORY_MAX_VERSIONS } from "./constants";
import type {
  GenerationHistoryRecord,
  GenerationHistoryVersion,
} from "./generationHistoryTypes";
import { isRecord } from "./isRecord";

/** Validate the history envelope and cursor with the caller's version guard. */
export function isGenerationHistoryRecord<Media, Meta>(
  value: unknown,
  isVersion: (
    version: unknown
  ) => version is GenerationHistoryVersion<Media, Meta>
): value is GenerationHistoryRecord<Media, Meta> {
  if (!isRecord(value)) {
    return false;
  }
  const {
    schemaVersion,
    canvasId,
    nodeId,
    versions,
    selectedVersionId,
    nextVersionNumber,
    updatedAt,
  } = value;
  if (
    schemaVersion !== 1 ||
    typeof canvasId !== "string" ||
    canvasId.length === 0 ||
    typeof nodeId !== "string" ||
    nodeId.length === 0 ||
    !Array.isArray(versions) ||
    versions.length > SYNC_HISTORY_MAX_VERSIONS ||
    !versions.every(isVersion) ||
    typeof nextVersionNumber !== "number" ||
    !Number.isInteger(nextVersionNumber) ||
    nextVersionNumber < 1 ||
    typeof updatedAt !== "number" ||
    !Number.isFinite(updatedAt) ||
    updatedAt < 0
  ) {
    return false;
  }

  const ids = new Set<string>();
  let previous = nextVersionNumber;
  for (const version of versions) {
    if (ids.has(version.id) || version.number >= previous) {
      return false;
    }
    ids.add(version.id);
    previous = version.number;
  }
  // A batch may have versions and no selection until its winner is chosen.
  return (
    selectedVersionId === null ||
    (typeof selectedVersionId === "string" && ids.has(selectedVersionId))
  );
}
