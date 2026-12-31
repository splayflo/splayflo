import { docMediaReferences, parseDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import type * as Y from "yjs";
import { NODES_MAP } from "@/canvasDoc/canvasDocLayout";
import { readDataValue } from "@/canvasDoc/readDataValue";
import { LEDGER_DATA_KEYS } from "@/nodes/llm/video/constants";
import { isOwnBatch } from "@/nodes/llm/video/isOwnBatch";
import { readImageBatch } from "@/nodes/llm/video/readImageBatch";
import { readModelBatch } from "@/nodes/llm/video/readModelBatch";
import { readVideoBatch } from "@/nodes/llm/video/readVideoBatch";
import type { PersistedJobBatch } from "@/nodes/llm/video/types";
import { assetIdShapesInRows } from "./assetIdShapesInRows";
import { SYNC_DOCS_STORE, SYNC_ROWS_STORE } from "./constants";
import { countDocRows } from "./countDocRows";
import { generationCommandStores } from "./generationCommandStores";
import { getGenerationCommandStore } from "./getGenerationCommandStore";
import { isDocCounters } from "./isDocCounters";
import { loadDocFromRows } from "./loadDocFromRows";
import { readGenerationAssetReferences } from "./readGenerationAssetReferences";
import {
  legacyGenerationStores,
  readLegacyGenerationEntries,
} from "./readLegacyGenerationSources";
import { readSyncOfferDue } from "./readSyncOfferDue";
import { readSyncRefusedFiles } from "./readSyncRefusedFiles";
import type { DatabasePending } from "./types";

const LEDGER_KEYS = Object.values(LEDGER_DATA_KEYS).flat();

/** Whether the document holds an unacked `l:` row or a `q:` row; a `docs` entry that is not counters is counted from the rows. */
async function holdsUnsent(
  tx: IDBTransaction,
  docId: string,
  counters: unknown
): Promise<boolean> {
  if (isDocCounters(counters)) {
    return counters.unsent > 0 || counters.held > 0;
  }
  try {
    const counted = await countDocRows(tx, docId);
    return counted.unsent > 0 || counted.held > 0;
  } catch (error) {
    console.warn(
      `flow: the rows of ${docId} cannot be counted; counting it as not on the server`,
      error
    );
    return true;
  }
}

/** An open batch this device drives (a ledger with no entries reads as no batch). */
function drives<TInput>(
  batch: PersistedJobBatch<TInput> | null,
  deviceId: string
): boolean {
  return batch !== null && !batch.finalized && isOwnBatch(batch, deviceId);
}

/** The open batches this device drives, each node's image, video and 3D model ledger read from the canvas document as the job driver reads them. */
function ownOpenBatches(doc: Y.Doc, deviceId: string): number {
  let count = 0;
  for (const nodeId of doc.getMap(NODES_MAP).keys()) {
    const data = Object.fromEntries(
      LEDGER_KEYS.map((key) => [key, readDataValue(doc, nodeId, key)])
    );
    count += drives(readImageBatch(data), deviceId) ? 1 : 0;
    count += drives(readVideoBatch(data), deviceId) ? 1 : 0;
    count += drives(readModelBatch(data), deviceId) ? 1 : 0;
  }
  return count;
}

/**
 * What one person's database holds that the server may lack, from this
 * device alone (sync spec §7, `AccountHandle.pendingFor`), read in one
 * readonly transaction over `docs`, `rows`, `meta` and the preview outbox if present:
 * - `changes`: the documents holding an unacked `l:` row or a `q:` row, each
 *   once (a `docs` entry that is not counters is counted from its rows; rows
 *   that cannot be counted count the document, logged);
 * - `runs`: the open batches this device drives (`isOwnBatch` against
 *   `deviceId`; a ledger with no entries reads as no batch), in every canvas
 *   document, a deleted canvas's included until its rows are dropped; a
 *   canvas document that cannot be loaded counts none, logged;
 * - `generationCommands`: pending outbox rows, parked included; when a
 *   person is named, also return the logical identities across both legacy layouts;
 * - `offerDue` (`readSyncOfferDue`);
 * - `refusedReferenced`: the hashes in `meta.refusedFiles` that a document
 *   refers to (`docMediaReferences` of each document loaded from its rows,
 *   `q:` rows included; a document that cannot be loaded scanned for
 *   asset-id shapes over its row bytes). Whether this device holds them is
 *   the media stores', not this database's.
 * Every document the database holds is read, as the live copies would read
 * it. Only rows that committed count: a batch still in a tab's write queue
 * is not in the database yet.
 */
export async function readDatabasePending(
  db: IDBDatabase,
  deviceId: string,
  personId?: string
): Promise<DatabasePending> {
  const tx = db.transaction([
    SYNC_DOCS_STORE,
    SYNC_ROWS_STORE,
    ...(personId === undefined
      ? generationCommandStores(db)
      : legacyGenerationStores(db)),
  ]);
  const docs = tx.objectStore(SYNC_DOCS_STORE);
  const [docIds, counters, offerDue, refusedFiles, legacyGeneration] =
    await Promise.all([
      promisifyRequest(docs.getAllKeys()),
      promisifyRequest<unknown[]>(docs.getAll()),
      readSyncOfferDue(tx),
      readSyncRefusedFiles(tx),
      personId === undefined
        ? promisifyRequest(getGenerationCommandStore(tx).count())
        : readLegacyGenerationEntries(tx, personId),
    ]);
  const generationIdentities =
    typeof legacyGeneration === "number"
      ? undefined
      : new Set(
          legacyGeneration.flatMap(({ kind, value, world }) => {
            if (kind !== "command") {
              return [];
            }
            return [
              JSON.stringify(
                value.operation === "action"
                  ? [world, value.batchId, value.action.commandId]
                  : [world, value.batchId]
              ),
            ];
          })
        );
  const generationCommands =
    typeof legacyGeneration === "number"
      ? legacyGeneration
      : (generationIdentities?.size ?? 0);
  const refused = new Set(refusedFiles);
  const refusedReferenced = new Set<string>();
  const noteReferences = (references: ReadonlySet<string>) => {
    for (const assetId of references) {
      if (refused.has(assetId)) {
        refusedReferenced.add(assetId);
      }
    }
  };
  if (
    typeof legacyGeneration === "number" &&
    generationCommands > 0 &&
    refused.size > 0
  ) {
    noteReferences(await readGenerationAssetReferences(tx));
  }
  if (typeof legacyGeneration !== "number" && refused.size > 0) {
    for (const entry of legacyGeneration) {
      if (entry.kind === "command") {
        noteReferences(new Set(entry.value.assetIds));
      }
    }
  }
  let changes = 0;
  let runs = 0;
  for (const [index, docId] of docIds.entries()) {
    const parsed = typeof docId === "string" ? parseDocId(docId) : null;
    if (typeof docId !== "string" || parsed === null) {
      console.warn(
        "flow: the docs store holds an entry for no document",
        docId
      );
      continue;
    }
    changes += (await holdsUnsent(tx, docId, counters[index])) ? 1 : 0;
    const canvas = parsed.kind === "canvas";
    if (!canvas && refused.size === 0) {
      continue;
    }
    let doc: Y.Doc;
    try {
      ({ doc } = await loadDocFromRows(tx, docId, { held: true }));
    } catch (error) {
      console.warn(
        `flow: ${docId} cannot be loaded from its rows; its runs are not counted, and its row bytes are scanned for refused files`,
        error
      );
      if (refused.size > 0) {
        noteReferences(await assetIdShapesInRows(tx, docId));
      }
      continue;
    }
    try {
      if (canvas) {
        runs += ownOpenBatches(doc, deviceId);
      }
      if (refused.size > 0) {
        noteReferences(docMediaReferences(doc));
      }
    } finally {
      doc.destroy();
    }
  }
  return {
    changes,
    runs,
    generationCommands,
    offerDue,
    refusedReferenced,
    ...(generationIdentities === undefined ? {} : { generationIdentities }),
  };
}
