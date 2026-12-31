import {
  CANVAS_DELETED_KEY,
  CANVAS_META,
  CANVAS_NODES,
  canvasDocId,
  docJson,
  parseDocId,
  readHistoryDoc,
  type SharedCanvasManifest,
  sharedCanvasRevision,
} from "@splayflo/sync";
import {
  SYNC_DELETED_STORE,
  SYNC_DOCS_STORE,
  SYNC_ROWS_STORE,
} from "./constants";
import { heldCanvasHistoryDocIds } from "./heldCanvasHistoryDocIds";
import { isCanvasDeleted } from "./isCanvasDeleted";
import { loadDocFromRows } from "./loadDocFromRows";
import { parseRowKey } from "./parseRowKey";
import { readSharedCanvasListing } from "./readSharedCanvasListing";

type Rows = Awaited<ReturnType<typeof loadDocFromRows>>;

function complete(rows: Rows): boolean {
  return (
    rows.rowKeys.length > 0 &&
    rows.waitingSince === null &&
    rows.doc.store.pendingStructs === null &&
    rows.doc.store.pendingDs === null &&
    rows.rowKeys.every((key) => {
      const parsed = parseRowKey(key);
      return parsed !== null && parsed.kind !== "q";
    })
  );
}

/** Reads the acknowledged mirror for a sync check or replacement precondition. */
export async function readSharedCanvasManifest(
  db: IDBDatabase,
  canvasId: string,
  options?: {
    awaitingRemoval?: (docId: string) => boolean;
    listingScope?: "canvas";
  }
): Promise<SharedCanvasManifest | null> {
  const tx = db.transaction([
    SYNC_DELETED_STORE,
    SYNC_DOCS_STORE,
    SYNC_ROWS_STORE,
  ]);
  if (await isCanvasDeleted(tx, canvasId)) {
    return null;
  }
  const graph = await loadDocFromRows(tx, canvasDocId(canvasId), {
    held: true,
  });
  try {
    if (
      !complete(graph) ||
      graph.doc.getMap(CANVAS_META).get(CANVAS_DELETED_KEY) === true
    ) {
      return null;
    }
    const listing = await readSharedCanvasListing(
      tx,
      canvasId,
      options?.listingScope ?? "account"
    );
    if (listing.kind !== "acknowledged") {
      return null;
    }
    const histories = new Map<string, string>();
    for (const docId of await heldCanvasHistoryDocIds(tx, canvasId)) {
      const doc = parseDocId(docId);
      if (
        doc === null ||
        doc.kind === "canvas" ||
        doc.kind === "list" ||
        options?.awaitingRemoval?.(docId)
      ) {
        return null;
      }
      const rows = await loadDocFromRows(tx, docId, { held: true });
      try {
        if (!complete(rows)) {
          return null;
        }
        if (graph.doc.getMap(CANVAS_NODES).has(doc.nodeId)) {
          const history = readHistoryDoc(rows.doc, doc.kind);
          if (history.canvasId !== canvasId || history.nodeId !== doc.nodeId) {
            return null;
          }
          histories.set(docId, sharedCanvasRevision(history));
        }
      } finally {
        rows.doc.destroy();
      }
    }
    return {
      graph: sharedCanvasRevision(docJson(graph.doc)),
      listing: listing.revision,
      histories: Object.fromEntries(histories),
    };
  } finally {
    graph.doc.destroy();
  }
}
