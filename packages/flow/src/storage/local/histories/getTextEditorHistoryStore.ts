import { createStore, type UseStore } from "idb-keyval";
import {
  FLOW_TEXT_EDITOR_HISTORY_DB_NAME,
  FLOW_TEXT_EDITOR_HISTORY_STORE_NAME,
} from "./constants";

let store: UseStore | undefined;

export function getTextEditorHistoryStore(): UseStore {
  if (!store) {
    store = createStore(
      FLOW_TEXT_EDITOR_HISTORY_DB_NAME,
      FLOW_TEXT_EDITOR_HISTORY_STORE_NAME
    );
  }
  return store;
}
