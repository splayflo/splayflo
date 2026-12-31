import { canvasDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { isRecord } from "@/utils/isRecord";
import {
  SYNC_DOCS_STORE,
  SYNC_OVERLAYS_STORE,
  SYNC_ROWS_STORE,
} from "./constants";
import { docRowsRange } from "./docRowsRange";
import type { CanvasOverlay, HeldCanvas, RowQueue } from "./types";

function isViewport(value: unknown): boolean {
  return (
    value === null ||
    (isRecord(value) &&
      typeof value.x === "number" &&
      typeof value.y === "number" &&
      typeof value.zoom === "number")
  );
}

function isCanvasOverlay(value: unknown): value is CanvasOverlay {
  return (
    isRecord(value) &&
    isViewport(value.viewport) &&
    isRecord(value.nodes) &&
    Object.values(value.nodes).every(isRecord)
  );
}

/**
 * What this device holds of a canvas (sync spec §7, `load`): whether its
 * document has rows, committed (`docs`) or still in the write queue, and its
 * overlay, read in one transaction. A canvas with neither is absent, or
 * waiting under `copy`. An overlay of the wrong shape reads as none and is
 * logged.
 */
export async function readHeldCanvas(
  db: IDBDatabase,
  queue: Pick<RowQueue, "queuedRowsFor"> | null,
  canvasId: string,
  transaction?: IDBTransaction
): Promise<HeldCanvas> {
  const docId = canvasDocId(canvasId);
  const tx =
    transaction ??
    db.transaction([
      queue === null ? SYNC_ROWS_STORE : SYNC_DOCS_STORE,
      SYNC_OVERLAYS_STORE,
    ]);
  const [committed, overlay] = await Promise.all([
    queue === null
      ? promisifyRequest(
          tx.objectStore(SYNC_ROWS_STORE).count(docRowsRange(docId))
        )
      : promisifyRequest(tx.objectStore(SYNC_DOCS_STORE).count(docId)),
    promisifyRequest<unknown>(
      tx.objectStore(SYNC_OVERLAYS_STORE).get(canvasId)
    ),
  ]);
  if (overlay !== undefined && !isCanvasOverlay(overlay)) {
    if (queue === null) {
      throw new Error(`The saved canvas overlay for ${canvasId} is unreadable`);
    }
    console.warn(
      `flow: the overlay of canvas ${canvasId} is not an overlay; it is read as none`
    );
  }
  return {
    rows: committed > 0 || (queue?.queuedRowsFor(docId).length ?? 0) > 0,
    overlay: isCanvasOverlay(overlay) ? overlay : null,
  };
}
