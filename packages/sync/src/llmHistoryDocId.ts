/** An LLM node's history document id: `llm:<canvasId>:<nodeId>`, each part encoded. */
export function llmHistoryDocId(canvasId: string, nodeId: string): string {
  return `llm:${encodeURIComponent(canvasId)}:${encodeURIComponent(nodeId)}`;
}
