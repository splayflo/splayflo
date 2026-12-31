import { promisifyRequest } from "idb-keyval";
import { sha256Blob } from "@/assets/sha256Blob";
import type { MediaStores } from "@/storage/local/media/types";
import { uploadQueueKey } from "@/storage/local/media/uploadQueueKey";
import { isRecord } from "@/utils/isRecord";
import { SYNC_META_STORE, SYNC_PEOPLE_KEY } from "./constants";
import { inSyncTransaction } from "./inSyncTransaction";
import { openSyncDatabaseToLook } from "./openSyncDatabaseToLook";
import { syncDatabaseName } from "./syncDatabaseName";

const INCARNATION_KEY = "protected-sign-out-incarnation";

type Comparable = string | boolean | null | Comparable[];

async function comparable(
  value: unknown,
  ancestors: ReadonlySet<object>
): Promise<Comparable> {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "string"
  ) {
    return value;
  }
  if (typeof value === "undefined" || typeof value === "bigint") {
    return [typeof value, String(value)];
  }
  if (typeof value === "number") {
    return ["number", Object.is(value, -0) ? "-0" : String(value)];
  }
  if (value instanceof Date) {
    return ["date", String(value.getTime())];
  }
  if (value instanceof Blob) {
    return [
      "blob",
      value.type,
      value instanceof File ? [value.name, String(value.lastModified)] : null,
      await sha256Blob(value),
    ];
  }
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
    const bytes =
      value instanceof ArrayBuffer
        ? value
        : new Uint8Array(
            value.buffer,
            value.byteOffset,
            value.byteLength
          ).slice().buffer;
    return [value.constructor.name, await sha256Blob(new Blob([bytes]))];
  }
  if (typeof value !== "object" || ancestors.has(value)) {
    throw new Error("Sign-out could not compare stored data");
  }
  const visited = new Set([...ancestors, value]);
  if (Array.isArray(value)) {
    return [
      "array",
      String(value.length),
      await comparable(Object.fromEntries(Object.entries(value)), visited),
    ];
  }
  if (Object.getPrototypeOf(value) === Object.prototype) {
    return [
      "record",
      ...(await Promise.all(
        Object.entries(value)
          .sort(([left], [right]) => (left < right ? -1 : Number(left > right)))
          .map(async ([key, entry]) => [key, await comparable(entry, visited)])
      )),
    ];
  }
  throw new Error("Sign-out could not compare a stored value of this type");
}

export async function fingerprintSignOutValue(value: unknown): Promise<string> {
  return await sha256Blob(
    new Blob([JSON.stringify(await comparable(value, new Set()))])
  );
}

/** Read every store definition, key and value in one committed snapshot. */
export async function fingerprintSignOutDatabase(
  db: IDBDatabase,
  stores: readonly string[] = [...db.objectStoreNames]
): Promise<string> {
  const tx = db.transaction(stores);
  const completed = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Sign-out read aborted"));
  });
  const contents = Promise.all(
    stores.map(async (name) => {
      const store = tx.objectStore(name);
      const indexes = [...store.indexNames].map((indexName) => {
        const index = store.index(indexName);
        return [indexName, index.keyPath, index.unique, index.multiEntry];
      });
      const [keys, values] = await Promise.all([
        promisifyRequest(store.getAllKeys()),
        promisifyRequest<unknown[]>(store.getAll()),
      ]);
      return [name, store.keyPath, store.autoIncrement, indexes, keys, values];
    })
  );
  const [snapshot] = await Promise.all([contents, completed]);
  return await fingerprintSignOutValue([db.name, db.version, snapshot]);
}

export async function fingerprintSignOutLegacyDatabase({
  indexedDB,
  personId,
  stamp,
}: {
  indexedDB: IDBFactory;
  personId: string;
  stamp?: string;
}): Promise<string | null> {
  const look = await openSyncDatabaseToLook(
    indexedDB,
    syncDatabaseName(personId)
  );
  if (look === null) {
    return null;
  }
  const { db } = look;
  let changed = false;
  const close = () => {
    changed = true;
    look.close();
  };
  db.onversionchange = close;
  db.onclose = close;
  try {
    if (stamp !== undefined) {
      await inSyncTransaction(
        db,
        [SYNC_META_STORE],
        async (tx) => {
          await promisifyRequest(
            tx.objectStore(SYNC_META_STORE).put(stamp, INCARNATION_KEY)
          );
        },
        { durability: "strict" }
      );
    }
    const fingerprint = await fingerprintSignOutDatabase(db);
    if (changed) {
      throw new Error("Legacy database changed during the sign-out check");
    }
    return fingerprint;
  } finally {
    look.close();
  }
}

export async function fingerprintSignOutRegistry(
  storage: Storage,
  personId: string
): Promise<string | null> {
  const text = storage.getItem(SYNC_PEOPLE_KEY);
  if (text === null) {
    return null;
  }
  const registry: unknown = JSON.parse(text);
  if (!isRecord(registry)) {
    throw new Error("Sign-out could not read the sync registry");
  }
  return Object.hasOwn(registry, personId)
    ? await fingerprintSignOutValue(registry[personId])
    : null;
}

/** Includes parked entries and unrecognized values under the owner's key prefix. */
export async function fingerprintSignOutUploads(
  stores: MediaStores,
  personId: string
): Promise<string> {
  const prefix = uploadQueueKey(personId, "");
  const rows = await stores.uploads("readonly", async (store) => {
    const end = `${prefix.slice(0, -1)}}`;
    const range = IDBKeyRange.bound(prefix, end, false, true);
    const [keys, values] = await Promise.all([
      promisifyRequest(store.getAllKeys(range)),
      promisifyRequest<unknown[]>(store.getAll(range)),
    ]);
    return [keys, values];
  });
  return await fingerprintSignOutValue(rows);
}
