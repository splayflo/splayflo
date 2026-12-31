import { collectMediaReferences, mediaReferencesInText } from "@splayflo/sync";
import { get, keys, type UseStore } from "idb-keyval";
import { listStoredCanvasIds } from "@/storage/local/canvases/listStoredCanvasIds";
import { readCanvasSnapshotText } from "@/storage/local/canvases/readCanvasSnapshotText";
import { getChatHistoryStore } from "@/storage/local/histories/getChatHistoryStore";
import { getLlmHistoryStore } from "@/storage/local/histories/getLlmHistoryStore";
import { getTextEditorHistoryStore } from "@/storage/local/histories/getTextEditorHistoryStore";
import { parseHistoryKey } from "@/storage/local/histories/parseHistoryKey";
import type { HistoryKind } from "@/storage/types";
import type { StoredHistoryReferences, StoredReferences } from "./types";

/**
 * Step 1 of a cleanup pass (storage seam §7): the raw text of every stored
 * snapshot, listed or not, and every raw history record, one record at a
 * time. Raw, so a record that fails validation still protects its media. A
 * key gone by the time it is read was removed during the pass and is skipped.
 * Any failed read rejects: a pass must not delete on a partial picture.
 */
export async function readStoredMediaReferences(
  storage: Storage
): Promise<StoredReferences> {
  const snapshots = new Map<string, Set<string>>();
  const unparseable: string[] = [];
  for (const id of listStoredCanvasIds(storage)) {
    const text = readCanvasSnapshotText(storage, id);
    if (text === null) {
      continue;
    }
    const read = mediaReferencesInText(text);
    if (!read.parsed) {
      unparseable.push(id);
    }
    snapshots.set(id, read.references);
  }

  const historyStores: [HistoryKind, UseStore][] = [
    ["llm", getLlmHistoryStore()],
    ["textEditor", getTextEditorHistoryStore()],
    ["chat", getChatHistoryStore()],
  ];
  const histories: StoredHistoryReferences[] = [];
  for (const [kind, store] of historyStores) {
    for (const key of await keys(store)) {
      const value: unknown = await get(key, store);
      if (value === undefined) {
        continue;
      }
      histories.push({
        kind,
        owner: typeof key === "string" ? parseHistoryKey(key) : null,
        references: collectMediaReferences(value),
      });
    }
  }

  return { snapshots, unparseable, histories };
}
