import { REMOTE_ORIGIN } from "@splayflo/sync";
import * as Y from "yjs";
import type { TabLiveDocs } from "./types";

/**
 * Applies an update another tab of the person relayed (sync spec §7, "Tabs
 * of one browser") to this tab's live copy, under `REMOTE_ORIGIN`: an apply
 * is no local transaction, so it writes no row. A copy still opening gets it
 * once it has opened, since its load may have read the rows before the
 * other tab's row committed. A document this tab does not have open is left
 * alone (the other tab's row holds the update), and so is a copy whose open
 * fails or that closes meanwhile. Answers whether the update was applied; one
 * Yjs refuses is logged and answers false.
 */
export async function applyTabRelay(
  live: Pick<TabLiveDocs, "get" | "open" | "openIds">,
  docId: string,
  update: Uint8Array
): Promise<boolean> {
  if (live.get(docId) === null) {
    if (!live.openIds().includes(docId)) {
      return false;
    }
    try {
      await live.open(docId);
    } catch {
      // The open's own caller hears why it failed.
      return false;
    }
  }
  const doc = live.get(docId);
  if (doc === null) {
    return false;
  }
  try {
    Y.applyUpdate(doc, update, REMOTE_ORIGIN);
  } catch (error) {
    console.warn(
      `flow: an update another tab relayed for ${docId} could not be applied`,
      error
    );
    return false;
  }
  return true;
}
