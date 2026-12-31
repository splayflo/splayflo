import { getMany, keys, type UseStore } from "idb-keyval";
import type { LegacyCanvas } from "@/storage/types";
import { getChatHistoryStore } from "./getChatHistoryStore";
import { getLlmHistoryStore } from "./getLlmHistoryStore";
import { getTextEditorHistoryStore } from "./getTextEditorHistoryStore";
import { parseHistoryKey } from "./parseHistoryKey";

/**
 * Every history record stored under `canvas:<canvasId>:node:`, in every
 * kind's store, exactly as stored and keyed by node id: `LegacyCanvas.records`
 * (sync spec §7). Raw, so a record that fails validation moves too. A key
 * `parseHistoryKey` cannot read is left out. A failed read rejects.
 */
export async function readCanvasHistoryRecords(
  canvasId: string
): Promise<LegacyCanvas["records"]> {
  // The keys first, then only this canvas's values: reading every value of
  // every canvas would grow with all that is stored.
  const read = async (store: UseStore): Promise<Record<string, unknown>> => {
    const owned: { key: string; nodeId: string }[] = [];
    for (const key of await keys(store)) {
      if (typeof key !== "string") {
        continue;
      }
      const owner = parseHistoryKey(key);
      if (owner !== null && owner.canvasId === canvasId) {
        owned.push({ key, nodeId: owner.nodeId });
      }
    }
    const values = await getMany<unknown>(
      owned.map(({ key }) => key),
      store
    );
    const records: Record<string, unknown> = {};
    owned.forEach(({ nodeId }, index) => {
      const value = values[index];
      // Deleted between the two reads: not stored, so not handed over.
      if (value !== undefined) {
        records[nodeId] = value;
      }
    });
    return records;
  };
  return {
    llm: await read(getLlmHistoryStore()),
    textEditor: await read(getTextEditorHistoryStore()),
    chat: await read(getChatHistoryStore()),
  };
}
