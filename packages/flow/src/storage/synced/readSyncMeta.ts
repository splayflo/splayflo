import { promisifyRequest } from "idb-keyval";
import {
  EMPTY_SYNC_META,
  SYNC_META_CURSOR_KEY,
  SYNC_META_LIST_KNOWN_KEY,
  SYNC_META_STORE,
  SYNC_META_STORE_ID_KEY,
  SYNC_META_WORLD_KEY,
} from "./constants";
import type { SyncMeta } from "./types";

/** One stored value: absent or malformed reads as `fallback`, and a malformed one is logged. */
async function readValue<T>(
  store: IDBObjectStore,
  key: string,
  isValid: (value: unknown) => value is T,
  fallback: T
): Promise<T> {
  const value: unknown = await promisifyRequest(store.get(key));
  if (value === undefined) {
    return fallback;
  }
  if (!isValid(value)) {
    console.warn(`flow: meta ${key} is malformed; reading it as unset`, value);
    return fallback;
  }
  return value;
}

function isName(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}

function isCursor(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

/**
 * The sync client's `meta` values (sync spec §6), read through the caller's
 * transaction over `meta`. A value that is absent reads as the empty default
 * (`EMPTY_SYNC_META`); one that is malformed reads as its default too, and
 * is logged, so a damaged value never stops the client: at worst it lists
 * again from 0.
 */
export async function readSyncMeta(tx: IDBTransaction): Promise<SyncMeta> {
  const store = tx.objectStore(SYNC_META_STORE);
  const [world, storeId, cursor, listKnown] = await Promise.all([
    readValue(store, SYNC_META_WORLD_KEY, isName, EMPTY_SYNC_META.world),
    readValue(store, SYNC_META_STORE_ID_KEY, isName, EMPTY_SYNC_META.storeId),
    readValue(store, SYNC_META_CURSOR_KEY, isCursor, EMPTY_SYNC_META.cursor),
    readValue(
      store,
      SYNC_META_LIST_KNOWN_KEY,
      isBoolean,
      EMPTY_SYNC_META.listKnown
    ),
  ]);
  return { world, storeId, cursor, listKnown };
}
