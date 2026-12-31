import { SYNC_META_STORE } from "./constants";
import { inRowsTransaction } from "./inRowsTransaction";
import { readSyncMeta } from "./readSyncMeta";
import type { SyncStatus } from "./types";
import { writeSyncMeta } from "./writeSyncMeta";

/**
 * Step 1 of every `open` (sync spec §8, §1): the world the `open` names,
 * against the one this database recorded. With none recorded, the `open`'s
 * world is recorded and matches; the same one matches; another is a
 * mismatch naming both, and the recorded world stays (only "Use this server"
 * changes it). One transaction reads and writes, so two tabs recording at
 * once agree.
 */
export function matchSyncWorld(
  db: IDBDatabase,
  world: string
): Promise<SyncStatus["world"]> {
  return inRowsTransaction(
    db,
    async (tx): Promise<SyncStatus["world"]> => {
      const recorded = (await readSyncMeta(tx)).world;
      if (recorded === null) {
        await writeSyncMeta(tx, { world });
        return { kind: "ok", name: world };
      }
      return recorded === world
        ? { kind: "ok", name: world }
        : { kind: "mismatch", copy: recorded, server: world };
    },
    [SYNC_META_STORE]
  );
}
