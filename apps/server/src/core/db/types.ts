import type { BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import type * as schema from "./schema";

/** The Drizzle handle over the app's database, typed with every table in `schema.ts`. */
export type AppDatabase = BunSQLiteDatabase<typeof schema>;
