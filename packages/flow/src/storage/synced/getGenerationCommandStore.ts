import {
  SYNC_DB_PREVIEW_VERSION,
  SYNC_GENERATION_COMMAND_KEY,
  SYNC_GENERATION_STORE,
  SYNC_GENERATION_WORLD_INDEX,
  SYNC_META_STORE,
} from "./constants";
import type { GenerationCommand } from "./types";

/** Use the preview store in place, or the reserved command keys in v1 meta. */
export function getGenerationCommandStore(tx: IDBTransaction) {
  const preview = tx.db.version === SYNC_DB_PREVIEW_VERSION;
  const store = tx.objectStore(
    preview ? SYNC_GENERATION_STORE : SYNC_META_STORE
  );
  const storedKey = (key: string[]): string[] =>
    preview ? key : [SYNC_GENERATION_COMMAND_KEY, ...key];
  const commandRange = (world?: string): IDBKeyRange => {
    const prefix = world === undefined ? storedKey([]) : storedKey([world]);
    // An array sorts after every string key, whatever the world or batch ID.
    return IDBKeyRange.bound(prefix, [...prefix, []], false, true);
  };

  return {
    get: (key: string[]): IDBRequest<unknown> => store.get(storedKey(key)),
    add: (row: GenerationCommand, key: string[]) =>
      store.add(row, storedKey(key)),
    put: (row: GenerationCommand, key: string[]) =>
      store.put(row, storedKey(key)),
    delete: (key: string[]) => store.delete(storedKey(key)),
    getAll: (world?: string): IDBRequest<unknown[]> => {
      if (!preview) {
        return store.getAll(commandRange(world));
      }
      return world === undefined
        ? store.getAll()
        : store.index(SYNC_GENERATION_WORLD_INDEX).getAll(world);
    },
    count: () => (preview ? store.count() : store.count(commandRange())),
  };
}
