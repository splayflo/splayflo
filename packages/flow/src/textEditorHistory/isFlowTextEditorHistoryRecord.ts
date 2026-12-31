import {
  FLOW_TEXT_EDITOR_HISTORY_LIMIT,
  FLOW_TEXT_EDITOR_HISTORY_SCHEMA_VERSION,
} from "./constants";
import { isFlowTextEditorVersion } from "./isFlowTextEditorVersion";
import type { FlowTextEditorHistoryRecord } from "./types";

export function isFlowTextEditorHistoryRecord(
  value: unknown
): value is FlowTextEditorHistoryRecord {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  if (
    !("schemaVersion" in value) ||
    value.schemaVersion !== FLOW_TEXT_EDITOR_HISTORY_SCHEMA_VERSION ||
    !("canvasId" in value) ||
    typeof value.canvasId !== "string" ||
    value.canvasId.length === 0 ||
    !("nodeId" in value) ||
    typeof value.nodeId !== "string" ||
    value.nodeId.length === 0 ||
    !("versions" in value) ||
    !Array.isArray(value.versions) ||
    !value.versions.every(isFlowTextEditorVersion) ||
    value.versions.length > FLOW_TEXT_EDITOR_HISTORY_LIMIT ||
    !("selectedVersionId" in value) ||
    !(
      value.selectedVersionId === null ||
      typeof value.selectedVersionId === "string"
    ) ||
    !("nextVersionNumber" in value) ||
    typeof value.nextVersionNumber !== "number" ||
    !Number.isInteger(value.nextVersionNumber) ||
    value.nextVersionNumber < 1 ||
    !("updatedAt" in value) ||
    typeof value.updatedAt !== "number" ||
    !Number.isFinite(value.updatedAt) ||
    value.updatedAt < 0
  ) {
    return false;
  }

  const versions = value.versions;
  const ids = new Set(versions.map((version) => version.id));
  const numbers = new Set(versions.map((version) => version.number));
  const maximumNumber = versions.reduce(
    (maximum, version) => Math.max(maximum, version.number),
    0
  );
  const selectionIsValid =
    versions.length === 0
      ? value.selectedVersionId === null
      : typeof value.selectedVersionId === "string" &&
        ids.has(value.selectedVersionId);
  const newestFirst = versions.every((version, index) => {
    const previous = versions[index - 1];
    return (
      index === 0 ||
      (previous !== undefined && previous.number > version.number)
    );
  });

  return (
    ids.size === versions.length &&
    numbers.size === versions.length &&
    newestFirst &&
    value.nextVersionNumber > maximumNumber &&
    selectionIsValid
  );
}
