import {
  SYNC_DB_PREVIEW_VERSION,
  SYNC_GENERATION_STORE,
  SYNC_META_STORE,
} from "./constants";

/** Include command and metadata reads or writes in the caller's transaction. */
export function generationCommandStores(db: IDBDatabase): string[] {
  return db.version === SYNC_DB_PREVIEW_VERSION
    ? [SYNC_META_STORE, SYNC_GENERATION_STORE]
    : [SYNC_META_STORE];
}
