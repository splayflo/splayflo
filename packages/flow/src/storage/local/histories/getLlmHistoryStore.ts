import { createStore, type UseStore } from "idb-keyval";
import {
  FLOW_LLM_HISTORY_DB_NAME,
  FLOW_LLM_HISTORY_STORE_NAME,
} from "./constants";

let store: UseStore | undefined;

export function getLlmHistoryStore(): UseStore {
  if (!store) {
    store = createStore(FLOW_LLM_HISTORY_DB_NAME, FLOW_LLM_HISTORY_STORE_NAME);
  }
  return store;
}
