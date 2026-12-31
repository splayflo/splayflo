import { parseDocId } from "@splayflo/sync";
import { isCanvasDeleted } from "./isCanvasDeleted";
import { isDocCounters } from "./isDocCounters";
import { isOfflineChanged } from "./isOfflineChanged";

/**
 * The one judgment of whether a document is offline-changed now (versions
 * spec §2), for both senders: the push (`readOfflineChanged`) and the
 * exchange (its loaded copy), so the two never disagree. It asks
 * `isOfflineChanged` with the document's `docs` value (`counters`: one that
 * is not counters is never offline-changed), the waiting time of the rows
 * the caller read (`waitingSince`), whether its canvas is in `owedCanvases`
 * or the document `demoted`, and whether its canvas is in the `deleted`
 * store, read through the caller's transaction over `deleted` only when
 * every other condition says yes (a deleted canvas only ever turns the
 * answer to no, so online typing reads nothing).
 */
export async function isOfflineChangedIn(
  tx: IDBTransaction,
  input: {
    docId: string;
    counters: unknown;
    waitingSince: number | null;
    now: number;
    owedCanvases: ReadonlySet<string>;
    demoted: (docId: string) => boolean;
  }
): Promise<boolean> {
  const { docId, counters } = input;
  if (!isDocCounters(counters)) {
    return false;
  }
  const parsed = parseDocId(docId);
  const canvasId =
    parsed === null || parsed.kind === "list" ? null : parsed.canvasId;
  const judged = {
    docId,
    held: counters.held,
    waitingSince: input.waitingSince,
    now: input.now,
    owed: canvasId !== null && input.owedCanvases.has(canvasId),
    demoted: input.demoted(docId),
  };
  if (!isOfflineChanged({ ...judged, canvasDeleted: false })) {
    return false;
  }
  return (
    canvasId === null ||
    isOfflineChanged({
      ...judged,
      canvasDeleted: await isCanvasDeleted(tx, canvasId),
    })
  );
}
