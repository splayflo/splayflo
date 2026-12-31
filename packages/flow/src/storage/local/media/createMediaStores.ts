import {
  ASSET_DB_NAME,
  ASSET_STORE_NAME,
  MEDIA_MARKS_DB_NAME,
  MEDIA_MARKS_STORE_NAME,
  MEDIA_UPLOADS_DB_NAME,
  MEDIA_UPLOADS_STORE_NAME,
} from "./constants";
import { createIndexedDbStore } from "./createIndexedDbStore";
import type { MediaStores } from "./types";

/**
 * One storage's media stores over its `IDBFactory` (the global `indexedDB`
 * when none is given), built once per storage and passed down to every
 * function that reads or writes them (sync spec §7). Nothing opens until
 * first use.
 */
export function createMediaStores(
  indexedDBFactory?: IDBFactory,
  options?: { existingOnly?: boolean; signal?: AbortSignal }
): MediaStores {
  return {
    assets: createIndexedDbStore(
      indexedDBFactory,
      ASSET_DB_NAME,
      ASSET_STORE_NAME,
      options
    ),
    marks: createIndexedDbStore(
      indexedDBFactory,
      MEDIA_MARKS_DB_NAME,
      MEDIA_MARKS_STORE_NAME
    ),
    uploads: createIndexedDbStore(
      indexedDBFactory,
      MEDIA_UPLOADS_DB_NAME,
      MEDIA_UPLOADS_STORE_NAME
    ),
  };
}
