import type { Database } from "bun:sqlite";
import { isGenerationUuid } from "@splayflo/wire";

/** Null means the store has not been initialized. Undefined means its identity is unusable. */
export function readGenerationStoreId(
  sqlite: Database
): string | null | undefined {
  const rows = sqlite
    .query<{ storeId: unknown }, []>("SELECT storeId FROM sync_store LIMIT 2")
    .all();
  if (rows.length === 0) {
    return null;
  }
  const identity = rows[0]?.storeId;
  return rows.length === 1 && isGenerationUuid(identity) ? identity : undefined;
}
