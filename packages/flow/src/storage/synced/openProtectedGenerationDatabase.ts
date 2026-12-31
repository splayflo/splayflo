import {
  PROTECTED_GENERATION_DISCOVERY_MARKER,
  protectedGenerationDatabaseName,
  protectedGenerationDiscoveryKey,
  protectedGenerationPersonId,
} from "./protectedGenerationDatabaseName";
import {
  PROTECTED_GENERATION_DB_VERSION,
  PROTECTED_GENERATION_STORE_NAMES,
} from "./protectedGenerationStores";
import type { OpenProtectedGenerationDatabaseOptions } from "./protectedGenerationTypes";
import type { PersonDatabase } from "./types";

function checkSchema(db: IDBDatabase, personId: string): void {
  if (db.version !== PROTECTED_GENERATION_DB_VERSION) {
    throw new DOMException(
      "The protected generation database requires a newer app",
      "VersionError"
    );
  }
  if (
    protectedGenerationPersonId(db.name) !== personId ||
    db.objectStoreNames.length !== PROTECTED_GENERATION_STORE_NAMES.length ||
    PROTECTED_GENERATION_STORE_NAMES.some(
      (store) => !db.objectStoreNames.contains(store)
    )
  ) {
    throw new DOMException(
      "Unreadable protected generation database schema",
      "InvalidStateError"
    );
  }
  const schema = db.transaction(PROTECTED_GENERATION_STORE_NAMES);
  for (const name of PROTECTED_GENERATION_STORE_NAMES) {
    const store = schema.objectStore(name);
    if (store.keyPath !== null || store.autoIncrement) {
      throw new DOMException(
        "Unreadable protected generation database keys",
        "InvalidStateError"
      );
    }
  }
}

/** Opens at the existing version. A look aborts IndexedDB's initial upgrade. */
export function openProtectedGenerationConnection(
  {
    indexedDB,
    personId,
    onVersionChange,
  }: Omit<OpenProtectedGenerationDatabaseOptions, "localStorage">,
  create: boolean
): Promise<PersonDatabase | null> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(protectedGenerationDatabaseName(personId));
    let refusedCreation = false;
    let blocked = false;
    request.onupgradeneeded = () => {
      if (blocked || !create) {
        refusedCreation = true;
        request.transaction?.abort();
        return;
      }
      for (const name of PROTECTED_GENERATION_STORE_NAMES) {
        request.result.createObjectStore(name);
      }
    };
    request.onerror = () => {
      if (refusedCreation && request.error?.name === "AbortError") {
        resolve(null);
      } else {
        reject(request.error);
      }
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error("The protected generation database is blocked"));
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      try {
        checkSchema(db, personId);
      } catch (error) {
        db.close();
        reject(error);
        return;
      }
      let closed = false;
      const close = () => {
        closed = true;
        db.close();
      };
      const lost = () => {
        if (!closed) {
          close();
          onVersionChange?.();
        }
      };
      db.onversionchange = lost;
      db.onclose = lost;
      resolve({ db, close });
    };
  });
}

/** Creates storage only for a caller explicitly starting protected work. */
export async function openProtectedGenerationDatabase({
  localStorage,
  ...options
}: OpenProtectedGenerationDatabaseOptions): Promise<PersonDatabase> {
  const key = protectedGenerationDiscoveryKey(options.personId);
  if (localStorage.getItem(key) !== PROTECTED_GENERATION_DISCOVERY_MARKER) {
    // Store the marker first so an interrupted create leaves only a harmless stale marker.
    localStorage.setItem(key, PROTECTED_GENERATION_DISCOVERY_MARKER);
  }
  const opened = await openProtectedGenerationConnection(options, true);
  if (opened === null) {
    throw new Error("The protected generation database could not open");
  }
  return opened;
}
