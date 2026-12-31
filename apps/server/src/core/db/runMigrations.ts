import { join } from "node:path";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { resolveApplicationDataRoot } from "@/utils/resolveApplicationDataRoot";
import type { AppDatabase } from "./types";

/**
 * `apps/server/drizzle`, found from the package root rather than the working
 * directory: the container runs from `/app`, `bun run dev` from
 * `apps/server`.
 */
const MIGRATIONS_FOLDER = join(resolveApplicationDataRoot(), "drizzle");

/**
 * Applies drizzle-kit's migrations, after boot SQL. Drizzle runs every
 * journal entry newer than the newest one it has recorded, so a change to an
 * existing table goes in boot SQL and its generated file becomes a
 * `SELECT 1;` no-op: the order stays intact and nothing runs twice.
 */
export function runMigrations(db: AppDatabase): void {
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
}
