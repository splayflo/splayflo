import type {
  FlowTextEditorHistoryRecord,
  FlowTextEditorVersion,
} from "./types";

/**
 * Finds the newest version imported from a specific source node/handle pair.
 * Versions are stored newest-first, so the first match is the most recent.
 */
export function findMostRecentImportedVersion(
  record: FlowTextEditorHistoryRecord,
  sourceNodeId: string,
  sourceHandle: string
): FlowTextEditorVersion | null {
  return (
    record.versions.find(
      (version) =>
        version.origin.type === "import" &&
        version.origin.sourceNodeId === sourceNodeId &&
        version.origin.sourceHandle === sourceHandle
    ) ?? null
  );
}
