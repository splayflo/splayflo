import { promisifyRequest, type UseStore } from "idb-keyval";

/**
 * idb-keyval's `createStore` over a given `IDBFactory`: idb-keyval's own
 * opens through the global `indexedDB`, so two storages in one page would
 * share every store. The same body: the database opens at first use, once,
 * and again after the browser closes the connection. Without a factory it
 * opens through the global `indexedDB`, read at first use as idb-keyval
 * reads it. idb-keyval's `get`, `set`, `del`, `keys` and `entries` take it as
 * their store.
 */
export function createIndexedDbStore(
  indexedDBFactory: IDBFactory | undefined,
  dbName: string,
  storeName: string,
  options?: { existingOnly?: boolean; signal?: AbortSignal }
): UseStore {
  if (options?.existingOnly) {
    const { signal } = options;
    return async (txMode, callback) => {
      signal?.throwIfAborted();
      if (txMode !== "readonly") {
        throw new DOMException("The media store is read-only", "ReadOnlyError");
      }
      const request = (indexedDBFactory ?? indexedDB).open(dbName);
      let missing = false;
      request.onupgradeneeded = () => {
        missing = true;
        request.transaction?.abort();
      };
      const db = await promisifyRequest(request).catch((error: unknown) => {
        if (missing) {
          throw new DOMException(
            "The media database is missing",
            "NotFoundError"
          );
        }
        throw error;
      });
      db.onversionchange = () => db.close();
      const close = () => db.close();
      signal?.addEventListener("abort", close, { once: true });
      try {
        signal?.throwIfAborted();
        if (!db.objectStoreNames.contains(storeName)) {
          throw new DOMException("The media store is missing", "NotFoundError");
        }
        return await callback(
          db.transaction(storeName, "readonly").objectStore(storeName)
        );
      } finally {
        signal?.removeEventListener("abort", close);
        close();
      }
    };
  }
  let opened: Promise<IDBDatabase> | undefined;
  const open = (): Promise<IDBDatabase> => {
    if (opened !== undefined) {
      return opened;
    }
    const request = (indexedDBFactory ?? indexedDB).open(dbName);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    const database = promisifyRequest(request);
    opened = database;
    database.then(
      (db) => {
        db.onclose = () => {
          opened = undefined;
        };
      },
      () => {
        opened = undefined;
      }
    );
    return database;
  };
  return (txMode, callback) =>
    open().then((db) =>
      callback(db.transaction(storeName, txMode).objectStore(storeName))
    );
}
