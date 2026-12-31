import type { Database } from "bun:sqlite";
import { migrateCompletions } from "./migrateCompletions";
import { migrateVideoJobs } from "./migrateVideoJobs";
import { migrateVideoStoreOwner } from "./migrateVideoStoreOwner";

/**
 * The shared hand-written SQL that creates and upgrades the tables that existed
 * before migrations, in the order `core/db` has always run it. Every step is
 * safe to repeat. A change to one of these tables goes here, and its
 * generated migration becomes a `SELECT 1;` no-op.
 */
export function applyBootSql(sqlite: Database): void {
  // First: recovery ownership must be decidable before anything else runs.
  migrateVideoStoreOwner(sqlite);
  migrateCompletions(sqlite);
  migrateVideoJobs(sqlite);
}
