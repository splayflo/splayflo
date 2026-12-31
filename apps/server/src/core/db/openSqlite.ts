import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { logEvent } from "@/core/logEvent";

/** How long SQLite waits for a lock held by another connection. */
const BUSY_TIMEOUT_MS = 5000;

/** Production found no database file and may not create one. */
export class MissingDatabaseError extends Error {
  readonly path: string;

  constructor(path: string) {
    super(
      `no database at ${path}: check DATABASE_PATH and the storage mount. For an existing installation, reconnect the original storage or restore the database and matching media from backup before restarting. For a new installation only, set SPLAYFLO_NEW_DATABASE=1 for the first start, then remove it.`
    );
    this.name = "MissingDatabaseError";
    this.path = path;
  }
}

/**
 * In production only a new installation may create the file. Check for a
 * missing file before opening it so other errors remain distinguishable.
 * Bun 1.4.2 requires readwrite: true alongside create: false even when the
 * database already exists.
 */
export function openSqlite(
  path: string,
  options: { production: boolean; allowNew: boolean }
): Database {
  const existed = existsSync(path);
  const mayCreate = !options.production || options.allowNew;
  if (!(existed || mayCreate)) {
    throw new MissingDatabaseError(path);
  }
  if (options.allowNew && existed) {
    logEvent(
      "WARNING",
      `SPLAYFLO_NEW_DATABASE=1 is set, but a database already exists at ${path}: remove the flag before restarting so the server refuses to start if the database goes missing.`
    );
  }

  const sqlite = new Database(path, { readwrite: true, create: mayCreate });
  // Set the lock timeout before the first startup statement.
  sqlite.run(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
  sqlite.run("PRAGMA journal_mode = WAL");
  return sqlite;
}
