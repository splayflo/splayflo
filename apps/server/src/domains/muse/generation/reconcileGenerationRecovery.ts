import type { Database } from "bun:sqlite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import {
  generationAssets,
  generationBatches,
  generationCommands,
  generationRuns,
  generationTargets,
  videoJobs,
} from "@/core/db/schema";
import { isSynchronousJob } from "@/core/llm/isSynchronousJob";
import { readGenerationStoreId } from "./readGenerationStoreId";

const synchronousJobKinds = JSON.stringify(
  videoJobs.modality.enumValues.flatMap((modality) =>
    videoJobs.provider.enumValues
      .filter((provider) => isSynchronousJob(provider, modality))
      .map((provider) => `${provider}:${modality}`)
  )
);

function checkGenerationSchema(sqlite: Database): void {
  const db = drizzle(sqlite);
  for (const table of [
    generationBatches,
    generationRuns,
    generationTargets,
    generationAssets,
    generationCommands,
  ]) {
    const { columns, name } = getTableConfig(table);
    try {
      // Qualified columns make SQLite reject missing names even with
      // double-quoted string compatibility enabled.
      db.all(sql`SELECT ${sql.join(columns, sql`, `)} FROM ${table} LIMIT 0`);
    } catch (cause) {
      throw new Error(`Generation recovery could not read ${name}`, { cause });
    }
  }
}

/**
 * Runs under the store owner at boot, or inside the stopped-server rotation
 * transaction. The identity is always read from this connection, including a
 * replacement written earlier in the rotation transaction.
 */
export function reconcileGenerationRecovery(sqlite: Database): void {
  sqlite
    .transaction(() => {
      checkGenerationSchema(sqlite);
      const currentStoreId = readGenerationStoreId(sqlite);
      if (currentStoreId === undefined) {
        throw new Error(
          "Generation recovery found an invalid sync store identity"
        );
      }
      if (
        currentStoreId === null &&
        sqlite
          .query(
            "SELECT 1 FROM muse_generation_batches WHERE status = 'accepted' LIMIT 1"
          )
          .get()
      ) {
        throw new Error(
          "Generation recovery found accepted work without a sync store identity"
        );
      }

      const changed = sqlite
        .query<{ batchId: string }, [string, string | null]>(`
        UPDATE muse_generation_runs AS run
        SET execution = CASE
              WHEN execution NOT IN ('waiting', 'executing') THEN execution
              WHEN output = 'ready' AND result IS NOT NULL THEN 'succeeded'
              WHEN NULLIF(providerJobId, '') IS NOT NULL THEN 'executing'
              WHEN execution = 'executing' AND (
                kind = 'text' OR EXISTS (
                  SELECT 1 FROM video_jobs AS job
                  WHERE job.id = run.runId
                    AND job.ownerId = run.personId
                    AND job.modality = run.kind
                    AND job.dispatchedAt = run.dispatchedAt
                    AND (job.provider || ':' || job.modality) IN (SELECT value FROM json_each(?))
                )
              ) THEN 'result_unknown'
              ELSE 'submission_unknown'
            END,
            diagnostic = CASE
              WHEN execution IN ('waiting', 'executing')
                AND (output != 'ready' OR result IS NULL)
                AND NULLIF(providerJobId, '') IS NULL
              THEN 'store_recovered'
              ELSE diagnostic
            END,
            recoveryDiagnostic = 'store_recovered'
        WHERE (recoveryDiagnostic IS NULL OR execution = 'waiting')
          AND EXISTS (
            SELECT 1 FROM muse_generation_batches AS batch
            WHERE batch.batchId = run.batchId
              AND batch.personId = run.personId
              AND batch.status = 'accepted'
              AND batch.protocol != 0
              AND batch.acceptedStoreId IS NOT ?
          )
        RETURNING batchId
      `)
        .all(synchronousJobKinds, currentStoreId);
      const bump = sqlite.prepare(`
        UPDATE muse_generation_batches
        SET revision = revision + 1,
            phase = CASE WHEN phase = 'queued' THEN 'running' ELSE phase END
        WHERE batchId = ?
      `);
      const interrupted = sqlite
        .query<{ batchId: string }, []>(`
        UPDATE muse_generation_runs
        SET execution = CASE
              WHEN output = 'ready' AND result IS NOT NULL THEN 'succeeded'
              ELSE 'result_unknown'
            END,
            diagnostic = CASE
              WHEN output = 'ready' AND result IS NOT NULL THEN diagnostic
              ELSE 'interrupted'
            END
        WHERE kind = 'text' AND execution = 'executing'
        RETURNING batchId
      `)
        .all();
      sqlite
        .prepare(`
        UPDATE usage_records AS usage
        SET status = CASE (
          SELECT execution FROM muse_generation_runs WHERE runId = usage.jobId
        )
          WHEN 'canceled' THEN 'cancelled'
          WHEN 'succeeded' THEN 'ok'
          WHEN 'failed' THEN 'failed'
          ELSE 'unknown'
        END
        WHERE status = 'running' AND kind = 'stream' AND EXISTS (
          SELECT 1 FROM muse_generation_runs AS run
          WHERE run.runId = usage.jobId AND run.personId = usage.personId
            AND run.kind = 'text'
        )
      `)
        .run();
      for (const batchId of new Set(
        [...changed, ...interrupted].map((run) => run.batchId)
      )) {
        bump.run(batchId);
      }
    })
    .immediate();
}
