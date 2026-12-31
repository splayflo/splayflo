import { syncStore } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";

/**
 * The database's sync store id, minted (a UUID) the first time a server boots
 * on it. A running server reads it once, at boot: devices compare it with the
 * one they recorded, and a new one makes each of them list from 0 and push
 * what it holds (a reset).
 */
export function mintSyncStoreId(db: AppDatabase, now: () => number): string {
  const row = db.select().from(syncStore).limit(1).get();
  if (row !== undefined) {
    return row.storeId;
  }
  const storeId = crypto.randomUUID();
  db.insert(syncStore).values({ storeId, createdAt: now() }).run();
  return storeId;
}
