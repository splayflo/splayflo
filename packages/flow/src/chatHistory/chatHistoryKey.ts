export function chatHistoryKey(canvasId: string, nodeId: string): string {
  return `canvas:${encodeURIComponent(canvasId)}:node:${encodeURIComponent(nodeId)}`;
}
