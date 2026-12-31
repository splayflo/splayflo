import { Database } from "bun:sqlite";
import { lstatSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { GENERATION_PROTOCOL } from "@splayflo/wire";
import { is } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import * as schema from "@/core/db/schema";
import { readGenerationStoreId } from "@/domains/muse/generation/readGenerationStoreId";
import { rotateSyncStoreId } from "@/domains/muse/sync/rotateSyncStoreId";
import { resolveApplicationDataRoot } from "@/utils/resolveApplicationDataRoot";

// Check the release's journal and the actual columns, including tables
// installed outside the journal. Never import the server's database opener.
function matchesSchema(sqlite: Database) {
  const expected = readMigrationFiles({
    migrationsFolder: join(resolveApplicationDataRoot(), "drizzle"),
  });
  const applied = sqlite
    .query<{ hash: string; created_at: number }, []>(
      "SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at"
    )
    .all();
  if (
    applied.length !== expected.length ||
    applied.some(
      (row, i) =>
        row.hash !== expected[i].hash ||
        row.created_at !== expected[i].folderMillis
    )
  ) {
    return false;
  }
  const info = sqlite.query<{ name: string }, [string]>(
    "SELECT name FROM pragma_table_info(?)"
  );
  for (const table of Object.values(schema)) {
    if (is(table, SQLiteTable)) {
      const { name, columns } = getTableConfig(table);
      const actual = new Set(info.all(name).map((column) => column.name));
      if (
        actual.size !== columns.length ||
        columns.some((column) => !actual.has(column.name))
      ) {
        return false;
      }
    }
  }
  return true;
}

/** Prepare a restored copy before the first restart. A refusal is safe to print. */
export function restoreMuse(
  env: Record<string, string | undefined>
): string | null {
  const path = env.DATABASE_PATH;
  if (!(path && isAbsolute(path)) || env.SPLAYFLO_NEW_DATABASE !== undefined) {
    return "Set an absolute DATABASE_PATH and unset SPLAYFLO_NEW_DATABASE.";
  }
  try {
    const file = lstatSync(path, { throwIfNoEntry: false });
    if (!(file?.isFile() && file.size) || file.nlink !== 1) {
      return "Use a separate, nonempty copy of the restored database.";
    }
    using sqlite = new Database(path, { readwrite: true, create: false });
    // Take the same write lock as server startup before checking ownership.
    // A clean shutdown removes the row even in a different PID namespace.
    return sqlite
      .transaction(() => {
        if (sqlite.query("SELECT 1 FROM video_store_owner LIMIT 1").get()) {
          return "Stop Muse and use a backup taken after a clean shutdown.";
        }
        if (!matchesSchema(sqlite)) {
          return "Use the same Muse release that created the backup.";
        }
        const before = readGenerationStoreId(sqlite);

        const current = sqlite
          .query(`
          SELECT 1 FROM sync_store WHERE minimumMuseMutationProtocol = ?
            AND typeof(createdAt) = 'integer' AND createdAt > 0
        `)
          .get(GENERATION_PROTOCOL);
        const owner = sqlite
          .query(`
          SELECT 1 FROM users u
          JOIN allowed_emails e ON e.email = u.email
          JOIN accounts a ON a.user_id = u.id AND a.account_id = u.id
          WHERE u.role = 'user' AND u.id <> 'dev' AND u.banned IS NOT 1
            AND u.email = lower(u.name) || '@muse.invalid'
            AND e.kind = 'person' AND e.role = 'user'
            AND a.provider_id = 'credential' AND a.password IS NOT NULL
          LIMIT 1
        `)
          .get();
        if (!(before && current && owner)) {
          return "Use a current standalone Muse backup with a configured owner.";
        }
        if (
          sqlite
            .query<{ integrity_check: string }, []>("PRAGMA integrity_check")
            .get()?.integrity_check !== "ok" ||
          sqlite.query("PRAGMA foreign_key_check").get()
        ) {
          return "The restored database failed SQLite integrity checks.";
        }
        const { after } = rotateSyncStoreId(sqlite, Date.now);
        // Chat claims prevent duplicate sends and hold replies awaiting History.
        // Agent authorizations must stay bound to the prior store.
        sqlite.run("UPDATE muse_chat_turns SET storeId = ? WHERE storeId = ?", [
          after,
          before,
        ]);
        return null;
      })
      .immediate();
  } catch {
    // SQLite errors can include the path, SQL or values from the backup.
    return "Restore failed. Check the stopped database copy and Muse release.";
  }
}

if (import.meta.main) {
  if (process.argv.length !== 2) {
    process.stderr.write("restoreMuse takes no arguments.\n");
    process.exitCode = 2;
  } else {
    const refusal = restoreMuse(process.env);
    if (refusal) {
      process.stderr.write(`${refusal}\n`);
      process.exitCode = 1;
    } else {
      process.stdout.write("Muse sync store ID rotated.\n");
    }
  }
}
