import { collectMediaReferences } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { listQueuedUploadHashes } from "@/storage/local/media/listQueuedUploadHashes";
import type { MediaStores } from "@/storage/local/media/types";
import {
  SYNC_DB_PREFIX,
  SYNC_DOCS_STORE,
  SYNC_OVERLAYS_STORE,
  SYNC_ROWS_STORE,
} from "./constants";
import { listProtectedGenerationPeople } from "./listProtectedGenerationPeople";
import { openSyncDatabaseToLook } from "./openSyncDatabaseToLook";
import { readDocumentReferences } from "./readDocumentReferences";
import {
  legacyGenerationStores,
  readLegacyGenerationEntries,
} from "./readLegacyGenerationSources";
import { readProtectedGenerationSummary } from "./readProtectedGenerationSummary";
import { readSyncRegistry } from "./readSyncRegistry";
import { syncDatabaseName } from "./syncDatabaseName";
import type { DeviceMediaReferences } from "./types";

/**
 * The person databases on this browser, by name: those the registry says
 * exist, and those `indexedDB.databases()` lists under `splayflo-sync:`, so a
 * database the registry lost (an unreadable registry is overwritten by the
 * next change) is still judged. On a browser without `databases()` (old
 * Firefox), the registry's alone (logged). One that rejects rejects: a
 * database it could not name would go unjudged.
 */
async function personDatabaseNames(
  indexedDB: IDBFactory,
  registered: readonly string[]
): Promise<Set<string>> {
  const names = new Set(registered);
  if (typeof indexedDB.databases !== "function") {
    console.warn(
      "flow: this browser cannot list its databases; the cleanup pass reads the ones the sync registry names"
    );
    return names;
  }
  for (const { name } of await indexedDB.databases()) {
    if (name?.startsWith(SYNC_DB_PREFIX)) {
      names.add(name);
    }
  }
  return names;
}

/** Every asset id one person database's documents, overlays and outbox name. */
async function readDatabaseReferences(db: IDBDatabase): Promise<Set<string>> {
  const personId = decodeURIComponent(db.name.slice(SYNC_DB_PREFIX.length));
  const tx = db.transaction([
    SYNC_DOCS_STORE,
    SYNC_ROWS_STORE,
    SYNC_OVERLAYS_STORE,
    ...legacyGenerationStores(db),
  ]);
  const committed = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(tx.error ?? new Error("Device media reference scan aborted"));
  });
  const [documents, overlays, generation] = await Promise.all([
    readDocumentReferences(tx),
    promisifyRequest<unknown[]>(tx.objectStore(SYNC_OVERLAYS_STORE).getAll()),
    readLegacyGenerationEntries(tx, personId),
    committed,
  ]);
  const references = new Set(documents);
  for (const entry of generation) {
    if (entry.kind === "command") {
      for (const id of entry.value.assetIds) {
        references.add(id);
      }
    }
  }
  for (const assetId of collectMediaReferences(overlays)) {
    references.add(assetId);
  }
  return references;
}

/**
 * What the synced kind's cleanup pass keeps (sync spec §11, "The device's
 * cleanup pass"):
 * - every document in every person database on this browser (the
 *   registry's, and those `indexedDB.databases()` lists), loaded,
 *   `docMediaReferences` (a document that fails to load scanned with
 *   `findAssetIdShapes` over its row bytes: `readDocumentReferences`), each
 *   database opened read-only, outside the editing lock, and closed at once
 *   (`openSyncDatabaseToLook`, which never creates or recreates one); one
 *   whose person's registry entry is marked `signingOut` is skipped and named
 *   in `skipped`, so the pass deletes nothing that run;
 * - every overlay (Merge Video's render, the media cursor): every asset id
 *   in it (`collectMediaReferences`);
 * - every retained person's pending generation commands and their original inputs;
 * - the legacy stores, through `legacy` (`legacy.mediaReferences()`);
 * - the upload queue's hashes, every person's.
 * Any read that fails rejects: a pass must not delete on a partial picture.
 */
export async function readDeviceMediaReferences(input: {
  indexedDB: IDBFactory;
  localStorage: Storage;
  stores: MediaStores;
  /** The `legacy` option's `legacy.mediaReferences`; null without one. */
  legacy: (() => Promise<Set<string>>) | null;
}): Promise<DeviceMediaReferences> {
  const registry = readSyncRegistry(input.localStorage);
  const signingOut = new Map<string, string>();
  const registered: string[] = [];
  for (const [personId, entry] of registry) {
    if (entry.signingOut !== null) {
      signingOut.set(syncDatabaseName(personId), personId);
    }
    if (entry.hasDatabase) {
      registered.push(syncDatabaseName(personId));
    }
  }

  const references = new Set<string>();
  const note = (found: ReadonlySet<string>) => {
    for (const assetId of found) {
      references.add(assetId);
    }
  };
  const skipped: string[] = [];
  for (const name of await personDatabaseNames(input.indexedDB, registered)) {
    const marked = signingOut.get(name);
    if (marked !== undefined) {
      skipped.push(marked);
      continue;
    }
    const look = await openSyncDatabaseToLook(input.indexedDB, name);
    if (look === null) {
      continue;
    }
    try {
      note(await readDatabaseReferences(look.db));
    } finally {
      look.close();
    }
  }

  for (const personId of await listProtectedGenerationPeople(
    input.indexedDB,
    input.localStorage
  )) {
    const found = await readProtectedGenerationSummary({
      indexedDB: input.indexedDB,
      localStorage: input.localStorage,
      personId,
    });
    note(found.references);
  }

  if (input.legacy !== null) {
    note(await input.legacy());
  }
  note(await listQueuedUploadHashes(input.stores));
  return { references, skipped };
}
