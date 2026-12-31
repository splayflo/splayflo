import { parseDocId, SYNC_FOLD_ROWS } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { CanvasDeletedError } from "@/storage/errors";
import {
  SYNC_DELETED_STORE,
  SYNC_DOCS_STORE,
  SYNC_META_MOVED_KEY,
  SYNC_META_OFFER_DUE_KEY,
  SYNC_META_STORE,
  SYNC_OVERLAYS_STORE,
} from "./constants";
import { isDocCounters } from "./isDocCounters";
import { isOfferCounter } from "./isOfferCounter";
import { putRows } from "./putRows";
import type { RowBatchContent, WrittenRowBatch } from "./types";
import { writeNativePromptDrafts } from "./writeNativePromptDrafts";

/** The canvas a document belongs to: its own, or its history's; null for the list. */
function canvasOf(docId: string): string | null {
  const parsed = parseDocId(docId);
  if (parsed === null) {
    throw new Error(`Not a document id: ${docId}`);
  }
  return parsed.kind === "list" ? null : parsed.canvasId;
}

/** An adoption's `meta` writes: `offerDue` raised by one, `movedFrom` added to `moved` once. */
async function noteAdoption(
  meta: IDBObjectStore,
  movedFrom: string | null
): Promise<void> {
  const offerDue: unknown = await promisifyRequest(
    meta.get(SYNC_META_OFFER_DUE_KEY)
  );
  // Judged as the readers judge it: a malformed counter (a negative one
  // included) throws until the daily repair, instead of being raised.
  if (offerDue !== undefined && !isOfferCounter(offerDue)) {
    throw new Error(`meta ${SYNC_META_OFFER_DUE_KEY} is not a counter`);
  }
  const raised = typeof offerDue === "number" ? offerDue + 1 : 1;
  await promisifyRequest(meta.put(raised, SYNC_META_OFFER_DUE_KEY));
  if (movedFrom === null) {
    return;
  }
  const moved: unknown = await promisifyRequest(meta.get(SYNC_META_MOVED_KEY));
  const ids: string[] = [];
  if (moved !== undefined) {
    if (
      !(Array.isArray(moved) && moved.every((id) => typeof id === "string"))
    ) {
      throw new Error(`meta ${SYNC_META_MOVED_KEY} is not a list of ids`);
    }
    ids.push(...moved);
  }
  if (!ids.includes(movedFrom)) {
    await promisifyRequest(meta.put([...ids, movedFrom], SYNC_META_MOVED_KEY));
  }
}

/**
 * Writes one batch of the write queue in the caller's transaction, which
 * spans `rows`, `docs`, `overlays` and `deleted` (and `meta` for an
 * adoption) (sync spec §6, "Writing rows"). A row of a canvas in the
 * `deleted` store, or of one of its histories, is dropped instead of
 * written, and so is that canvas's overlay; an adoption touching such a
 * canvas throws `CanvasDeletedError` instead, so its transaction keeps
 * nothing. The rest go through `putRows` (counted) and each overlay is put
 * under its canvas id; an adoption also raises `offerDue` and records its
 * `movedFrom`. Answers the rows written, the deleted canvases met and the
 * documents written whose rows a fold can reduce (`rowCount` less `held`:
 * `q:` rows are never folded) reached `SYNC_FOLD_ROWS`, which the
 * caller folds in a transaction of its own once this one commits.
 */
export async function writeRowBatch(
  tx: IDBTransaction,
  { rows, overlays, adoption }: RowBatchContent
): Promise<WrittenRowBatch> {
  const canvasIds = new Set(overlays.keys());
  for (const { docId } of rows) {
    const canvasId = canvasOf(docId);
    if (canvasId !== null) {
      canvasIds.add(canvasId);
    }
  }
  const deletedStore = tx.objectStore(SYNC_DELETED_STORE);
  const deletedCanvases = new Set<string>();
  for (const canvasId of canvasIds) {
    if ((await promisifyRequest(deletedStore.count(canvasId))) > 0) {
      deletedCanvases.add(canvasId);
    }
  }
  const [deleted] = deletedCanvases;
  if (adoption !== null && deleted !== undefined) {
    throw new CanvasDeletedError(deleted);
  }

  const written = rows.filter(({ docId }) => {
    const canvasId = canvasOf(docId);
    return canvasId === null || !deletedCanvases.has(canvasId);
  });
  await putRows(tx, written);
  if (written.some(({ promptDrafts }) => promptDrafts !== undefined)) {
    await writeNativePromptDrafts(tx.objectStore(SYNC_META_STORE), written);
  }
  const overlayStore = tx.objectStore(SYNC_OVERLAYS_STORE);
  for (const [canvasId, overlay] of overlays) {
    if (!deletedCanvases.has(canvasId)) {
      await promisifyRequest(overlayStore.put(overlay, canvasId));
    }
  }
  if (adoption !== null) {
    await noteAdoption(tx.objectStore(SYNC_META_STORE), adoption.movedFrom);
  }

  const docs = tx.objectStore(SYNC_DOCS_STORE);
  const foldDue: string[] = [];
  for (const docId of new Set(written.map((row) => row.docId))) {
    const counters: unknown = await promisifyRequest(docs.get(docId));
    if (
      isDocCounters(counters) &&
      counters.rowCount - counters.held >= SYNC_FOLD_ROWS
    ) {
      foldDue.push(docId);
    }
  }
  return {
    written: written.map(({ promptDrafts: _proof, ...row }) => row),
    deletedCanvases,
    foldDue,
  };
}
