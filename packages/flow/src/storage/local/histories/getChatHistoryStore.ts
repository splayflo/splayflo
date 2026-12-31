import { createStore, type UseStore } from "idb-keyval";
import {
  FLOW_CHAT_HISTORY_DB_NAME,
  FLOW_CHAT_HISTORY_STORE_NAME,
} from "./constants";

let store: UseStore | undefined;

export function getChatHistoryStore(): UseStore {
  if (!store) {
    store = createStore(
      FLOW_CHAT_HISTORY_DB_NAME,
      FLOW_CHAT_HISTORY_STORE_NAME
    );
  }
  return store;
}
