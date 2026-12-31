import { promisifyRequest } from "idb-keyval";
import { SYNC_META_STORE, SYNC_META_STORE_ID_KEY } from "./constants";
import type {
  PromptRecoveryScope,
  PromptRecoveryStorage,
  PromptRecoveryTarget,
  StoredPromptRecovery,
} from "./promptRecoveryTypes";

export function sameRecoveryField(
  a: PromptRecoveryTarget,
  b: PromptRecoveryTarget
): boolean {
  return (
    a.node.id === b.node.id &&
    a.field === b.field &&
    a.node.incarnation.client === b.node.incarnation.client &&
    a.node.incarnation.clock === b.node.incarnation.clock
  );
}

export function promptRecoveryKey(
  storeId: string,
  canvasId: string
): IDBValidKey {
  return ["agent-prompt-recovery", storeId, canvasId];
}

/** Recovery is stored in this person's existing database, under the exact store and canvas. */
export function createPromptRecoveryStorage(
  database: (scope: PromptRecoveryScope) => Promise<IDBDatabase | null>
): PromptRecoveryStorage {
  async function scoped<T>(
    scope: PromptRecoveryScope,
    mode: IDBTransactionMode,
    otherwise: T,
    run: (
      meta: IDBObjectStore,
      key: IDBValidKey,
      records: StoredPromptRecovery[]
    ) => T
  ): Promise<T> {
    const db = await database(scope);
    if (db === null) {
      return otherwise;
    }
    const tx = db.transaction(SYNC_META_STORE, mode);
    const complete = promisifyRequest(tx);
    const meta = tx.objectStore(SYNC_META_STORE);
    const key = promptRecoveryKey(scope.storeId, scope.canvasId);
    const [activeStore, records] = await Promise.all([
      promisifyRequest(meta.get(SYNC_META_STORE_ID_KEY)),
      promisifyRequest<StoredPromptRecovery[] | undefined>(meta.get(key)),
    ]);
    const result =
      activeStore === scope.storeId ? run(meta, key, records ?? []) : otherwise;
    await complete;
    return result;
  }

  return {
    list: (scope) =>
      scoped<StoredPromptRecovery[] | null>(
        scope,
        "readonly",
        null,
        (_meta, _key, records) => records
      ),
    put: (scope, record, expectedId) =>
      scoped(scope, "readwrite", false, (meta, key, records) => {
        const current = records.find((item) => sameRecoveryField(item, record));
        if (expectedId !== undefined && current?.id !== expectedId) {
          return false;
        }
        meta.put(
          [
            ...records.filter((item) => !sameRecoveryField(item, record)),
            record,
          ],
          key
        );
        return true;
      }),
    remove: (scope, id) =>
      scoped(scope, "readwrite", false, (meta, key, records) => {
        const next = records.filter((entry) => entry.id !== id);
        if (next.length === records.length) {
          return false;
        }
        if (next.length === 0) {
          meta.delete(key);
        } else {
          meta.put(next, key);
        }
        return true;
      }),
  };
}
