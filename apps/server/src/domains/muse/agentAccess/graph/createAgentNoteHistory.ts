import type { SyncHistoryRecord } from "@splayflo/sync";

export function createAgentNoteHistory(
  canvasId: string,
  nodeId: string,
  id: string,
  markdown: string,
  now: number
): SyncHistoryRecord {
  return {
    schemaVersion: 1,
    canvasId,
    nodeId,
    selectedVersionId: id,
    nextVersionNumber: 2,
    updatedAt: now,
    versions: [
      {
        id,
        number: 1,
        markdown,
        createdAt: now,
        parentVersionId: null,
        origin: { type: "manual" },
      },
    ],
  };
}
