import type { Database } from "bun:sqlite";

/**
 * Graceful shutdown only. A crash deliberately leaves the row intact so the
 * next process has a complete PID to test for liveness.
 */
export function releaseVideoStoreOwner(sqlite: Database, token: string): void {
  sqlite
    .prepare("DELETE FROM video_store_owner WHERE singleton = 1 AND token = ?")
    .run(token);
}
