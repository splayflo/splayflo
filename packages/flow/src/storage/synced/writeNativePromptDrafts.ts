import { parseDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { SYNC_META_STORE_ID_KEY } from "./constants";
import {
  promptRecoveryKey,
  sameRecoveryField,
} from "./createPromptRecoveryStorage";
import type { StoredPromptRecovery } from "./promptRecoveryTypes";
import type { DeviceRow } from "./types";

/** Persist exact authoring proof with the corresponding unacknowledged native row. */
export async function writeNativePromptDrafts(
  meta: IDBObjectStore,
  rows: readonly DeviceRow[]
): Promise<void> {
  const storeId: unknown = await promisifyRequest(
    meta.get(SYNC_META_STORE_ID_KEY)
  );
  if (typeof storeId !== "string") {
    return;
  }
  const touched = new Map<string, StoredPromptRecovery[]>();
  for (const { docId, rowKey, promptDrafts, acked } of rows) {
    const doc = parseDocId(docId);
    if (promptDrafts === undefined || doc?.kind !== "canvas" || acked) {
      continue;
    }
    const key = promptRecoveryKey(storeId, doc.canvasId);
    const records =
      touched.get(doc.canvasId) ??
      (await promisifyRequest<StoredPromptRecovery[] | undefined>(
        meta.get(key)
      )) ??
      [];
    for (const { before, after } of promptDrafts) {
      const index = records.findIndex((entry) =>
        sameRecoveryField(entry, after)
      );
      const previous = records[index];
      if (
        previous !== undefined &&
        (previous.conflict !== undefined ||
          previous.decision !== undefined ||
          previous.draftRevision !== before.revision)
      ) {
        continue;
      }
      const record = {
        id: JSON.stringify([rowKey, after.node.id, after.field]),
        node: after.node,
        field: after.field,
        original: previous?.original ?? before.snapshot,
        baseRevision: previous?.baseRevision ?? before.revision,
        draft: after.snapshot,
        draftRevision: after.revision,
      };
      if (index >= 0) {
        records[index] = record;
      } else {
        records.push(record);
      }
    }
    touched.set(doc.canvasId, records);
  }
  for (const [canvasId, records] of touched) {
    await promisifyRequest(
      meta.put(records, promptRecoveryKey(storeId, canvasId))
    );
  }
}
