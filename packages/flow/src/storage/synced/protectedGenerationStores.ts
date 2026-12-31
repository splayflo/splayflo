import { promisifyRequest } from "idb-keyval";
import { inSyncTransaction } from "./inSyncTransaction";
import { protectedGenerationPersonId } from "./protectedGenerationDatabaseName";
import type { ProtectedGenerationRows } from "./protectedGenerationTypes";
import { readProtectedGenerationRow } from "./readProtectedGenerationRow";

export const PROTECTED_GENERATION_DB_VERSION = 1;
export const PROTECTED_GENERATION_PURGE_WORLD = "";

export const PROTECTED_GENERATION_STORES = {
  commands: "commands",
  receipts: "receipts",
  uncertainty: "uncertainty",
  worldState: "worldState",
  inputs: "inputs",
  migration: "migration",
  targetReservations: "targetReservations",
  purge: "purge",
} satisfies { [Name in keyof ProtectedGenerationRows]: Name };

export type ProtectedGenerationStoreName = keyof ProtectedGenerationRows;

export const PROTECTED_GENERATION_STORE_NAMES = Object.values(
  PROTECTED_GENERATION_STORES
);

/** The callback performs IndexedDB work only. Writes resolve after complete. */
export function inProtectedGenerationTransaction<T>(
  db: IDBDatabase,
  stores: readonly ProtectedGenerationStoreName[],
  work: (tx: IDBTransaction) => Promise<T>
): Promise<T> {
  return inSyncTransaction(
    db,
    stores,
    (tx) => {
      if (tx.durability !== "strict") {
        throw new Error("Strict protected generation writes are unavailable");
      }
      return work(tx);
    },
    { durability: "strict" }
  );
}

/** A checked view over one transaction. Omit world for person-wide recovery and counts. */
export function protectedGenerationStore<
  Name extends ProtectedGenerationStoreName,
>(
  tx: IDBTransaction,
  name: Name,
  { personId, world }: { personId: string; world?: string }
) {
  if (protectedGenerationPersonId(tx.db.name) !== personId) {
    throw new Error(
      "The protected generation database belongs to a different person"
    );
  }
  if (tx.db.version !== PROTECTED_GENERATION_DB_VERSION) {
    throw new DOMException(
      "The protected generation database requires a newer app",
      "VersionError"
    );
  }
  const store = tx.objectStore(name);
  const checkWorld = (key: readonly string[]) => {
    if (
      (world !== undefined && key[0] !== world) ||
      (name === "purge"
        ? key[0] !== PROTECTED_GENERATION_PURGE_WORLD
        : !key[0]?.trim())
    ) {
      throw new Error("Invalid protected generation world scope");
    }
  };
  const checkRow = (value: unknown) => {
    const entry = readProtectedGenerationRow(name, value, personId);
    checkWorld(entry.key);
    return entry;
  };
  const read = (value: unknown, physicalKey: IDBValidKey) => {
    const { key, row } = checkRow(value);
    if (
      !Array.isArray(physicalKey) ||
      key.length !== physicalKey.length ||
      !key.every((part, i) => part === physicalKey[i])
    ) {
      throw new Error("Invalid protected generation record key");
    }
    return row;
  };
  const get = async (key: readonly string[]) => {
    checkWorld(key);
    const cursor = await promisifyRequest(store.openCursor([...key]));
    return cursor === null ? null : read(cursor.value, cursor.primaryKey);
  };
  const write = async (
    operation: "add" | "put",
    row: ProtectedGenerationRows[Name]
  ) => {
    if (tx.durability !== "strict") {
      throw new Error("Strict protected generation writes are unavailable");
    }
    const entry = checkRow(row);
    await promisifyRequest(store[operation](entry.row, entry.key));
  };
  return {
    get,
    getAll: async () => {
      // The next string sorts after every compound key starting with this world.
      const range =
        world === undefined
          ? undefined
          : IDBKeyRange.bound([world], [`${world}\0`], false, true);
      const [keys, values] = await Promise.all([
        promisifyRequest(store.getAllKeys(range)),
        promisifyRequest<unknown[]>(store.getAll(range)),
      ]);
      return keys.map((key, i) => read(values[i], key));
    },
    add: (row: ProtectedGenerationRows[Name]) => write("add", row),
    put: (row: ProtectedGenerationRows[Name]) => write("put", row),
    delete: async (key: readonly string[]) => {
      if (tx.durability !== "strict") {
        throw new Error("Strict protected generation writes are unavailable");
      }
      if ((await get(key)) !== null) {
        await promisifyRequest(store.delete([...key]));
      }
    },
  };
}
