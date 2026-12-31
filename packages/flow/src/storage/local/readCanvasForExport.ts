import { getMany, type UseStore } from "idb-keyval";
import { chatHistoryKey } from "@/chatHistory/chatHistoryKey";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import type { LocalCanvases } from "@/storage/local/canvases/types";
import { getChatHistoryStore } from "@/storage/local/histories/getChatHistoryStore";
import { getLlmHistoryStore } from "@/storage/local/histories/getLlmHistoryStore";
import { getTextEditorHistoryStore } from "@/storage/local/histories/getTextEditorHistoryStore";
import type { CanvasForExport, Read } from "@/storage/types";
import { textEditorHistoryKey } from "@/textEditorHistory/textEditorHistoryKey";

/**
 * The local kind's `canvases.readForExport`: the snapshot as `load` answers
 * it, and the stored history records of the nodes it holds, exactly as
 * stored, keyed by their storage key (`llmHistoryKey`,
 * `textEditorHistoryKey`, `chatHistoryKey`), so an import puts them back under the same keys.
 * A node with no record is left out; a record that fails validation is kept
 * as it is. Reads only, outside any lease or record queue: wait for
 * `storage.idle()` first to see the last write.
 */
export async function readCanvasForExport(
  load: LocalCanvases["load"],
  canvasId: string
): Promise<Read<CanvasForExport>> {
  const loaded = await load(canvasId);
  if (loaded.kind !== "present") {
    return loaded;
  }
  const { snapshot } = loaded.value;
  const nodeIds = snapshot.nodes.map((node) => node.id);
  const read = async (
    keyOf: (canvasId: string, nodeId: string) => string,
    store: UseStore
  ): Promise<Record<string, unknown>> => {
    const keys = nodeIds.map((nodeId) => keyOf(canvasId, nodeId));
    const values: unknown[] = await getMany(keys, store);
    return Object.fromEntries(
      keys.flatMap((key, index) =>
        values[index] === undefined ? [] : [[key, values[index]]]
      )
    );
  };
  return {
    kind: "present",
    value: {
      snapshot,
      histories: {
        llm: await read(llmHistoryKey, getLlmHistoryStore()),
        textEditor: await read(
          textEditorHistoryKey,
          getTextEditorHistoryStore()
        ),
        chat: await read(chatHistoryKey, getChatHistoryStore()),
      },
    },
  };
}
