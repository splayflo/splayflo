import type { Database } from "bun:sqlite";
import { isClientJobId } from "@splayflo/wire";
import { createGenerationRetention } from "@/domains/muse/generation/createGenerationRetention";
import type { SunoHistoryTargetReader } from "@/domains/muse/generation/readSunoHistoryTarget";

export type CollectExpiredDeps = {
  sqlite: Database;
  now: () => number;
  removeFile: (path: string) => Promise<void>;
  removeCandidates?: (jobId: string) => Promise<void>;
  discardSunoResult?: (runId: string) => Promise<void>;
  readSunoTarget?: SunoHistoryTargetReader;
};

type Claimable = { id: string; artifactPath: string | null };

/**
 * GC's conditional delete races the pending→materializing claim inside SQLite:
 * if materialization wins, this skips the row; if this wins, the later claim
 * matches zero rows and creates no file.
 */
export async function collectExpiredVideoJobs(
  deps: CollectExpiredDeps
): Promise<{ deleted: string[]; filesRemoved: number }> {
  const now = deps.now();
  const generation = createGenerationRetention(
    deps.sqlite,
    now,
    deps.readSunoTarget
  );
  const selectClaimable = deps.sqlite.query<Claimable, [number, number]>(
    `SELECT id, artifactPath FROM video_jobs
     WHERE expiresAt IS NOT NULL AND expiresAt <= ?
       AND (capacityHeldUntil IS NULL OR capacityHeldUntil <= ?)
       AND artifactStatus != 'materializing'`
  );
  const deleteRow = deps.sqlite.prepare(
    `DELETE FROM video_jobs
     WHERE id = ? AND expiresAt IS NOT NULL AND expiresAt <= ?
       AND (capacityHeldUntil IS NULL OR capacityHeldUntil <= ?)
       AND artifactStatus != 'materializing'`
  );
  const tombstone = deps.sqlite.prepare(
    "UPDATE job_intents SET state = 'cancelled', createdAt = ? WHERE jobId = ? AND state = 'claimed'"
  );
  const dropIntent = deps.sqlite.prepare(
    "DELETE FROM job_intents WHERE jobId = ? AND state = 'claimed'"
  );

  const candidates = selectClaimable.all(now, now);
  const collected: { id: string; artifactPath: string | null }[] = [];

  const claim = deps.sqlite.transaction((row: Claimable): boolean => {
    if (generation?.retainJob(row.id)) {
      return false;
    }
    if (deleteRow.run(row.id, now, now).changes !== 1) {
      return false;
    }
    if (isClientJobId(row.id)) {
      tombstone.run(now, row.id);
    } else {
      dropIntent.run(row.id);
    }
    return true;
  });

  for (const candidate of candidates) {
    if (claim.immediate(candidate)) {
      collected.push(candidate);
    }
  }

  let filesRemoved = 0;
  for (const row of collected) {
    await deps.removeCandidates?.(row.id).catch(() => undefined);
    if (row.artifactPath !== null) {
      await deps.removeFile(row.artifactPath).catch(() => undefined);
      filesRemoved += 1;
    }
  }

  for (const runId of generation?.collectPayloads() ?? []) {
    await deps.discardSunoResult?.(runId).catch(() => undefined);
  }
  return { deleted: collected.map((row) => row.id), filesRemoved };
}
