import { canvasDocId, parseDocId } from "@splayflo/sync";
import type * as Y from "yjs";
import { isHistoryDocId } from "./isHistoryDocId";
import type { TabLiveDocs } from "./types";

/**
 * Closes a canvas's live copy in this tab, if it is still `doc` (a newer one
 * opened since is left alone), and its histories' copies with it (sync spec
 * §7: "A history's live document closes with its canvas's"), unless a copy of
 * the canvas is still open or opening: its histories stay with it. With no
 * `doc` (a session whose lease was stale at once took none) only the
 * histories' copies close, on the same condition.
 */
export function closeCanvasCopy(
  live: Pick<TabLiveDocs, "get" | "close" | "openIds">,
  canvasId: string,
  doc: Y.Doc | null
): void {
  const docId = canvasDocId(canvasId);
  if (doc !== null && live.get(docId) === doc) {
    live.close(docId);
  }
  const open = live.openIds();
  if (open.includes(docId)) {
    return;
  }
  for (const id of open) {
    const parsed = parseDocId(id);
    if (isHistoryDocId(parsed) && parsed.canvasId === canvasId) {
      live.close(id);
    }
  }
}
