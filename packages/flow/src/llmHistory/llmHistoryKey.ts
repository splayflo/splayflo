export function llmHistoryKey(canvasId: string, nodeId: string): string {
  return `canvas:${encodeURIComponent(canvasId)}:node:${encodeURIComponent(nodeId)}`;
}
