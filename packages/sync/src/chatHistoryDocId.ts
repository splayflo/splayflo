/** A chat node's history document id: `chat:<canvasId>:<nodeId>`, each part encoded. */
export function chatHistoryDocId(canvasId: string, nodeId: string): string {
  return `chat:${encodeURIComponent(canvasId)}:${encodeURIComponent(nodeId)}`;
}
