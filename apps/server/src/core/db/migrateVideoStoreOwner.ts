import type { Database } from "bun:sqlite";

/**
 * Runs before every other migration: recovery ownership must be decidable
 * before any process reconciles a row it did not write.
 */
export function migrateVideoStoreOwner(sqlite: Database): void {
  sqlite.run(`
    CREATE TABLE IF NOT EXISTS video_store_owner (
      singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
      token     TEXT NOT NULL,
      pid       INTEGER NOT NULL,
      createdAt INTEGER NOT NULL
    )
  `);
}
