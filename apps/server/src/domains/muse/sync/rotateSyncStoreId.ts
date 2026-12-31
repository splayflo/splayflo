import type { Database } from "bun:sqlite";
import { GENERATION_PROTOCOL } from "@splayflo/wire";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { generationBatches, syncStore } from "@/core/db/schema";
import { reconcileGenerationRecovery } from "@/domains/muse/generation/reconcileGenerationRecovery";

/**
 * Replaces the sync store id and quarantines old generation intents in one
 * transaction. `before` is null on a database with no previous store id.
 * Run after restoring a database, with the server stopped: the server reads
 * the id only at boot.
 */
export function rotateSyncStoreId(
  sqlite: Database,
  now: () => number,
  afterGenerationCutover = false
): { before: string | null; after: string } {
  const db = drizzle(sqlite);
  return sqlite
    .transaction(() => {
      const identities = db.select().from(syncStore).limit(2).all();
      const before = identities[0];
      if (
        identities.length > 1 ||
        (before &&
          (typeof before.storeId !== "string" || before.storeId.length === 0))
      ) {
        throw new Error("Cannot rotate an invalid sync store identity");
      }
      if (
        !before &&
        db
          .select({ id: generationBatches.batchId })
          .from(generationBatches)
          .where(eq(generationBatches.status, "accepted"))
          .get()
      ) {
        throw new Error(
          "Cannot rotate a missing sync store identity with accepted work"
        );
      }
      const after = crypto.randomUUID();
      db.delete(syncStore).run();
      db.insert(syncStore)
        .values({
          storeId: after,
          createdAt: now(),
          minimumMuseMutationProtocol: afterGenerationCutover
            ? Math.max(
                before?.minimumMuseMutationProtocol ?? 0,
                GENERATION_PROTOCOL
              )
            : before?.minimumMuseMutationProtocol,
        })
        .run();
      reconcileGenerationRecovery(sqlite);
      return { before: before?.storeId ?? null, after };
    })
    .immediate();
}
