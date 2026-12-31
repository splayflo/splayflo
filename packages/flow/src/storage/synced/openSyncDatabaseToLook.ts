import { SYNC_DB_PREVIEW_VERSION, SYNC_DB_VERSION } from "./constants";
import type { PersonDatabase } from "./types";

/**
 * A read-only look at a person database by its name (sync spec §6): an open
 * that would create it (it is not there, or was deleted meanwhile) is
 * aborted in `upgradeneeded` and answers null, so a look never creates or
 * recreates one. Existing databases open at their own version. A future
 * version is refused so pending checks and cleanup cannot use a partial
 * view of its data. On `versionchange` it closes, with nothing else: only the
 * person's own tab reloads. It reads no registry and writes nothing:
 * `openPersonDatabaseToLook` asks the registry and `indexedDB.databases()`
 * first, and the cleanup pass looks at the databases either names, since the
 * registry may have lost one (§11).
 */
export function openSyncDatabaseToLook(
  indexedDB: IDBFactory,
  name: string,
  options?: { signal?: AbortSignal; onConnectionLost?: () => void }
): Promise<PersonDatabase | null> {
  return new Promise((resolve, reject) => {
    const signal = options?.signal;
    signal?.throwIfAborted();
    const request = indexedDB.open(name);
    let creating = false;
    let opened: IDBDatabase | null = null;
    const close = (): void => {
      signal?.removeEventListener("abort", canceled);
      if (opened !== null) {
        opened.onversionchange = null;
        opened.onclose = null;
        opened.close();
        opened = null;
      }
    };
    const canceled = (): void => {
      close();
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", canceled, { once: true });
    request.onupgradeneeded = () => {
      creating = true;
      request.transaction?.abort();
    };
    request.onerror = () => {
      close();
      if (creating) {
        resolve(null);
      } else {
        reject(request.error);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      opened = db;
      if (signal?.aborted) {
        close();
        return;
      }
      if (
        db.version !== SYNC_DB_VERSION &&
        db.version !== SYNC_DB_PREVIEW_VERSION
      ) {
        close();
        reject(
          new DOMException(
            "The sync database requires a newer app",
            "VersionError"
          )
        );
        return;
      }
      const lost = (): void => {
        close();
        options?.onConnectionLost?.();
      };
      db.onversionchange = lost;
      db.onclose = lost;
      resolve({ db, close });
    };
  });
}
