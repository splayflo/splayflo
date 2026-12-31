import { openProtectedGenerationDatabaseToLook } from "./openProtectedGenerationDatabaseToLook";
import { openSyncDatabaseToLook } from "./openSyncDatabaseToLook";
import { protectedGenerationStore } from "./protectedGenerationStores";
import type { OpenProtectedGenerationDatabaseToLookOptions } from "./protectedGenerationTypes";
import { readLegacyGenerationSources } from "./readLegacyGenerationSources";
import { syncDatabaseName } from "./syncDatabaseName";

const FENCE_STORES = [
  "commands",
  "receipts",
  "uncertainty",
  "worldState",
  "migration",
  "targetReservations",
] satisfies Parameters<typeof protectedGenerationStore>[1][];

/** A cached or rolled-back writer cannot take over server-owned generation. */
export async function hasRetainedGeneration(
  options: OpenProtectedGenerationDatabaseToLookOptions & {
    world: string;
  }
): Promise<boolean> {
  const { personId, world, indexedDB } = options;
  try {
    const source = await openSyncDatabaseToLook(
      indexedDB,
      syncDatabaseName(personId)
    );
    if (source !== null) {
      try {
        const legacy = await readLegacyGenerationSources(source.db, personId);
        if (
          (legacy.status !== "readable" && legacy.status !== "absent") ||
          (legacy.status === "readable" &&
            legacy.entries.some((entry) => entry.world === world))
        ) {
          return true;
        }
      } finally {
        source.close();
      }
    }
    const found = await openProtectedGenerationDatabaseToLook(options);
    if (found === null) {
      return false;
    }
    try {
      const tx = found.db.transaction(FENCE_STORES);
      const rows = await Promise.all(
        FENCE_STORES.map((store) =>
          protectedGenerationStore(tx, store, { personId, world }).getAll()
        )
      );
      return rows.some((records) => records.length > 0);
    } finally {
      found.close();
    }
  } catch {
    // Read failures cannot prove that the old driver is safe to start.
    return true;
  }
}
