import type { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { DATABASE_PATH } from "@/constants/server";
import { logEvent } from "@/core/logEvent";
import { applyBootSql } from "./applyBootSql";
import { MissingDatabaseError, openSqlite } from "./openSqlite";
import * as schema from "./schema";

/**
 * Check for a missing production database before opening the file. Creating
 * an empty file first would hide the missing database on the next startup.
 */
function openDatabase(): Database {
  try {
    return openSqlite(DATABASE_PATH, {
      production: process.env.NODE_ENV === "production",
      allowNew: process.env.SPLAYFLO_NEW_DATABASE === "1",
    });
  } catch (error) {
    if (error instanceof MissingDatabaseError) {
      logEvent("ERROR", error.message);
      process.exit(1);
    }
    throw error;
  }
}

export const sqlite = openDatabase();
applyBootSql(sqlite);
export const db = drizzle(sqlite, { schema });
