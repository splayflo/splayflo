/** A text editor's history document id: `text:<canvasId>:<nodeId>`, each part encoded. */
export function textHistoryDocId(canvasId: string, nodeId: string): string {
  return `text:${encodeURIComponent(canvasId)}:${encodeURIComponent(nodeId)}`;
}
