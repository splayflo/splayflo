import { parseDocId } from "@splayflo/sync";

/**
 * Where a document's Update goes among those of one request (sync spec §8):
 * canvases first (0), then histories (1), then the list (2), so the list
 * never names a canvas the server has not received. Sort by it with a stable
 * sort; documents in one place keep their order.
 */
export function updateSendOrder(docId: string): number {
  const kind = parseDocId(docId)?.kind;
  if (kind === "canvas") {
    return 0;
  }
  return kind === "list" ? 2 : 1;
}
