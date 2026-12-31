/** A canvas's document id: `canvas:<canvasId>`, the id encoded. */
export function canvasDocId(canvasId: string): string {
  return `canvas:${encodeURIComponent(canvasId)}`;
}
