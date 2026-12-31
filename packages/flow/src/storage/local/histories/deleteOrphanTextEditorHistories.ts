import { del, get, keys } from "idb-keyval";
import { textEditorHistoryKey } from "@/textEditorHistory/textEditorHistoryKey";
import { isRecord } from "@/utils/isRecord";
import { getTextEditorHistoryStore } from "./getTextEditorHistoryStore";

/**
 * Canvas undo keeps a removed node's history, so a restored node keeps its
 * versions. The orphans go at the next mount instead: a record whose node the
 * loaded graph does not hold, and which was not written after this editor
 * mounted, whether or not it can be read. The second condition protects a
 * paste or an import, which writes its records before it adds its nodes.
 *
 * `runForRecord` runs each record's check-and-delete; the canvas session
 * passes its record queue, so the delete never interleaves with a write to
 * the same record.
 */
export async function deleteOrphanTextEditorHistories(input: {
  canvasId: string;
  liveNodeIds: ReadonlySet<string>;
  before: number;
  runForRecord?: (
    nodeId: string,
    task: () => Promise<boolean>
  ) => Promise<boolean>;
}): Promise<number> {
  const store = getTextEditorHistoryStore();
  const prefix = textEditorHistoryKey(input.canvasId, "");
  const runForRecord =
    input.runForRecord ??
    ((_nodeId: string, task: () => Promise<boolean>) => task());
  const canvasKeys = (await keys(store)).filter(
    (key): key is string => typeof key === "string" && key.startsWith(prefix)
  );
  let deleted = 0;
  for (const key of canvasKeys) {
    const nodeId = decodeURIComponent(key.slice(prefix.length));
    const removed = await runForRecord(nodeId, async () => {
      const record: unknown = await get(key, store);
      if (record === undefined || input.liveNodeIds.has(nodeId)) {
        return false;
      }
      // Judged by its key, not by validation: a record that fails validation
      // is deleted too, or its media would stay pinned for good (storage
      // seam §5). Only a readable time can protect it, as it protects a
      // paste or an import that writes before its nodes exist.
      const updatedAt =
        isRecord(record) && typeof record.updatedAt === "number"
          ? record.updatedAt
          : null;
      if (updatedAt !== null && updatedAt >= input.before) {
        return false;
      }
      await del(key, store);
      return true;
    });
    if (removed) {
      deleted += 1;
    }
  }
  return deleted;
}
