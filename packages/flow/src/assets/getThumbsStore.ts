import { createStore, type UseStore } from "idb-keyval";
import { THUMB_DB_NAME, THUMB_STORE_NAME } from "./constants";

let store: UseStore | undefined;
let databaseName = THUMB_DB_NAME;

/** Selects the thumbnail database and resets the lazy store for test isolation. */
export function configureThumbsStore(name = THUMB_DB_NAME): void {
  databaseName = name;
  store = undefined;
}

/** Lazily created idb-keyval store for generated previews. Never call at module scope. */
export function getThumbsStore(): UseStore {
  if (!store) {
    store = createStore(databaseName, THUMB_STORE_NAME);
  }
  return store;
}
