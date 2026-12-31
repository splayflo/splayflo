import {
  SYNC_DB_PREVIEW_VERSION,
  SYNC_DELETED_STORE,
  SYNC_DOCS_HELD_INDEX,
  SYNC_DOCS_STORE,
  SYNC_DOCS_UNSENT_INDEX,
  SYNC_META_STORE,
  SYNC_OVERLAYS_STORE,
  SYNC_ROWS_STORE,
} from "./constants";
import { syncDatabaseName } from "./syncDatabaseName";
import type { OpenPersonDatabaseOptions, PersonDatabase } from "./types";
import { updateSyncPerson } from "./updateSyncPerson";

/** Version 1's stores. Every key is out of line: the values hold no key. */
function createStores(db: IDBDatabase): void {
  db.createObjectStore(SYNC_ROWS_STORE);
  const docs = db.createObjectStore(SYNC_DOCS_STORE);
  docs.createIndex(SYNC_DOCS_UNSENT_INDEX, "unsent");
  docs.createIndex(SYNC_DOCS_HELD_INDEX, "held");
  db.createObjectStore(SYNC_OVERLAYS_STORE);
  db.createObjectStore(SYNC_META_STORE);
  db.createObjectStore(SYNC_DELETED_STORE);
}

/**
 * Opens the person's own database, `splayflo-sync:<encoded personId>`, at
 * its existing version through the given `IDBFactory` (sync spec §6). It sets
 * `hasDatabase` in the registry first, so no read-only look ever finds a
 * database whose entry says no; a registry write that fails rejects and
 * opens nothing. Version 1 defines the five original stores:
 * `rows` (`[docId, rowKey]`), `docs` (`docId`, indexed on `unsent` and
 * `held`), `overlays` and `deleted` (`canvasId`), and `meta`. New profiles
 * use this schema so cached builds requesting version 1 can still reopen.
 * Preview version 2 profiles retain their existing stores. On `versionchange`
 * (a delete or an upgrade elsewhere) the connection closes
 * and `onVersionChange` is called; so it is on `close`, which the browser
 * fires when it closes the connection itself (storage cleared, a quota
 * purge), since every later batch would fail at the head for good. It is
 * called once per connection, never for both events, and never after
 * `close()`, which closes without the call, as `forget` must before it
 * deletes.
 */
export async function openPersonDatabase({
  indexedDB,
  localStorage,
  locks,
  personId,
  onVersionChange,
}: OpenPersonDatabaseOptions): Promise<PersonDatabase> {
  await updateSyncPerson(localStorage, locks, personId, (entry) => ({
    ...entry,
    hasDatabase: true,
  }));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(syncDatabaseName(personId));
    request.onupgradeneeded = () => {
      createStores(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (db.version > SYNC_DB_PREVIEW_VERSION) {
        db.close();
        reject(
          new DOMException(
            "The sync database requires a newer app",
            "VersionError"
          )
        );
        return;
      }
      let gone = false;
      const lost = () => {
        if (gone) {
          return;
        }
        gone = true;
        db.close();
        onVersionChange();
      };
      db.onversionchange = lost;
      db.onclose = lost;
      resolve({
        db,
        close: () => {
          gone = true;
          db.close();
        },
      });
    };
  });
}
