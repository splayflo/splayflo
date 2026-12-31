import type { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { applyBootSql } from "@/core/db/applyBootSql";
import { openSqlite } from "@/core/db/openSqlite";
import { runMigrations } from "@/core/db/runMigrations";
import * as schema from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";

/**
 * A database for one test: a fresh temporary file opened the way `core/db`
 * opens the live one, with boot SQL and every migration applied. Stores take
 * its `db`; `cleanup` closes it and deletes its directory.
 */
export function createMuseTestDatabase(extend?: (sqlite: Database) => void): {
  path: string;
  sqlite: Database;
  db: AppDatabase;
  cleanup(): void;
} {
  const dir = mkdtempSync(join(tmpdir(), "splayflo-db-"));
  const path = join(dir, "sqlite.db");
  const sqlite = openSqlite(path, { production: false, allowNew: false });
  applyBootSql(sqlite);
  extend?.(sqlite);
  const db = drizzle(sqlite, { schema });
  runMigrations(db);
  return {
    path,
    sqlite,
    db,
    cleanup: () => {
      sqlite.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
