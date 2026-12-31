import { docMediaReferences, parseDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import type * as Y from "yjs";
import { assetIdShapesInRows } from "./assetIdShapesInRows";
import { SYNC_DOCS_STORE } from "./constants";
import { loadDocFromRows } from "./loadDocFromRows";

/**
 * Every asset id the documents of one person's database refer to (sync spec
 * §11: the offer pass's references, and the cleanup pass's), read through
 * the caller's transaction over `docs` and `rows`: each document the `docs`
 * store names, loaded from every row as a live copy loads it (`q:` rows
 * included), and `docMediaReferences` of it (pending bytes included). A
 * document that cannot be loaded is scanned for asset-id shapes over its row
 * bytes (`assetIdShapesInRows`), and logged; a `docs` key that names no
 * document is skipped, and logged.
 */
export async function readDocumentReferences(
  tx: IDBTransaction
): Promise<Set<string>> {
  const docIds = await promisifyRequest(
    tx.objectStore(SYNC_DOCS_STORE).getAllKeys()
  );
  const references = new Set<string>();
  const note = (found: ReadonlySet<string>) => {
    for (const assetId of found) {
      references.add(assetId);
    }
  };
  for (const docId of docIds) {
    if (typeof docId !== "string" || parseDocId(docId) === null) {
      console.warn(
        "flow: the docs store holds an entry for no document",
        docId
      );
      continue;
    }
    let doc: Y.Doc;
    try {
      ({ doc } = await loadDocFromRows(tx, docId, { held: true }));
    } catch (error) {
      console.warn(
        `flow: ${docId} cannot be loaded from its rows; its row bytes are scanned for the files it refers to`,
        error
      );
      note(await assetIdShapesInRows(tx, docId));
      continue;
    }
    try {
      note(docMediaReferences(doc));
    } finally {
      doc.destroy();
    }
  }
  return references;
}
