import {
  LIST_CANVASES,
  LIST_DOC_ID,
  nextRecoveredCanvasNumber,
} from "@splayflo/sync";
import { addCanvasListEntry } from "./addCanvasListEntry";
import { readCanvasList } from "./readCanvasList";
import { readRelistCandidates } from "./readRelistCandidates";
import type { SyncClient, TabLiveDocs } from "./types";

/**
 * The cleanup pass's recovered canvases (sync spec §11, "Recovered
 * canvases"), in the tab that holds the signed-in person's database, never
 * while it takes no edit (`mayEdit`: inert under a sign-out, or stopped),
 * asked before anything is read and again right before the write. Only
 * once its client is caught up: the canvas documents `readRelistCandidates`
 * finds that the list's live copy lacks (this device's own rows, the newest
 * more than `RELIST_AFTER_MS` old, deleted neither way); with none, nothing
 * is exchanged. Otherwise a fresh exchange of the list (`exchangeList`), and
 * the candidates read again, so a canvas the exchange brought into the list,
 * or deleted meanwhile, is left alone; one the exchange could not make
 * relists nothing. Each canvas still lost gets a list entry, "Recovered
 * canvas N" numbered after those listed (`nextRecoveredCanvasNumber`),
 * `createdAt` and `editedAt` now, `nodeCount` its document's, all in one
 * write of the list's live copy, which resolves once its row committed.
 * Answers how many were relisted.
 */
export async function relistLostCanvases(input: {
  db: IDBDatabase;
  live: Pick<TabLiveDocs, "get" | "write">;
  client: Pick<SyncClient, "$status" | "exchangeList">;
  now: () => number;
  /** Whether the tab takes edits: false while it is inert under a sign-out, or stopped. */
  mayEdit: () => boolean;
}): Promise<number> {
  const { db, live, client, now, mayEdit } = input;
  const list = live.get(LIST_DOC_ID);
  if (list === null || !client.$status.get().caughtUp || !mayEdit()) {
    return 0;
  }
  const listed = (canvasId: string) =>
    list.getMap<unknown>(LIST_CANVASES).has(canvasId);
  if ((await readRelistCandidates(db, { now: now(), listed })).length === 0) {
    return 0;
  }
  if (!(await client.exchangeList())) {
    return 0;
  }
  const lost = await readRelistCandidates(db, { now: now(), listed });
  if (lost.length === 0 || !mayEdit()) {
    return 0;
  }
  const at = now();
  let relisted = 0;
  await live.write(LIST_DOC_ID, (doc) => {
    let number = nextRecoveredCanvasNumber(readCanvasList(doc));
    for (const { canvasId, nodeCount } of lost) {
      if (doc.getMap<unknown>(LIST_CANVASES).has(canvasId)) {
        continue;
      }
      addCanvasListEntry(doc, {
        id: canvasId,
        name: `Recovered canvas ${number}`,
        createdAt: at,
        editedAt: at,
        nodeCount,
      });
      number += 1;
      relisted += 1;
    }
  });
  return relisted;
}
