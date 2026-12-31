import { MESHY_T25_ENDPOINT } from "@splayflo/models/contracts/models/fal/meshyT25";
import type { Database } from "bun:sqlite";
import { ne } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { videoJobs } from "@/core/db/schema";
import { isSynchronousJob } from "@/core/llm/isSynchronousJob";
import { logEvent } from "@/core/logEvent";
import type { FileJobResult } from "@/domains/muse/media/types";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { artifactPathFor } from "../artifacts/artifactPathFor";
import { recoverGenerationArtifact } from "../artifacts/recoverGenerationArtifact";
import {
  GATEWAY_MATERIALIZATION_ATTEMPTS,
  OPENROUTER_MATERIALIZATION_ATTEMPTS,
} from "./constants";
import { parseDispatchContract } from "./parseDispatchContract";
import { casPublishArtifact } from "./sql/casPublishArtifact";
import { casReleaseMaterializer } from "./sql/casReleaseMaterializer";
import { casTerminalVideoJob } from "./sql/casTerminalVideoJob";
import { casUnknownVideoJob } from "./sql/casUnknownVideoJob";
import { isGenerationJobLinked } from "./sql/isGenerationJobLinked";
import { promoteIntentToInconsistent } from "./sql/promoteIntentToInconsistent";
import { releaseGenerationMediaPreparation } from "./sql/releaseGenerationMediaPreparation";
import { GENERATION_PREPARATION_TOKEN_PREFIX } from "./sql/reserveGenerationMediaPreparation";
import type { VideoJobRow } from "./types";

export type RecoverVideoJobsDeps = {
  sqlite: Database;
  mediaDir: string;
  bootToken: string;
  now: () => number;
  ttlMs: number;
  listFiles: () => Promise<readonly string[]>;
  fileExists: (path: string) => Promise<boolean>;
  statFile: (path: string) => Promise<{ size: number }>;
  removeFile: (path: string) => Promise<void>;
  /** Files a result recovery publishes, as `runMaterialization` files its own. */
  fileJobResult: FileJobResult;
  /** The SHA-256 of a file, 64 lowercase hex (`hashFile`). */
  hashFile: (path: string) => Promise<string>;
};

export type RecoveryReport = {
  published: string[];
  reset: string[];
  blocked: string[];
  failed: string[];
  unknown: string[];
  orphanFilesRemoved: number;
};

function maxAttemptsFor(row: VideoJobRow): number {
  return isSynchronousJob(row.provider, row.modality)
    ? GATEWAY_MATERIALIZATION_ATTEMPTS
    : OPENROUTER_MATERIALIZATION_ATTEMPTS;
}

function recoverGenerationReservation(
  deps: RecoverVideoJobsDeps,
  row: VideoJobRow,
  now: number
): "unlinked" | "retained" | "unknown" {
  const { sqlite } = deps;
  if (!isGenerationJobLinked(sqlite, row.id)) {
    return "unlinked";
  }
  const link = sqlite
    .query<
      {
        execution: string;
        dispatchedAt: number | null;
        providerJobId: string | null;
        stopRequestedAt: number | null;
        current: number | null;
      },
      [string, string | null, string]
    >(`
    SELECT run.execution, run.dispatchedAt, run.providerJobId, batch.stopRequestedAt,
           batch.acceptedStoreId = (
             SELECT MIN(storeId) FROM sync_store
             HAVING COUNT(*) = 1 AND typeof(MIN(storeId)) = 'text' AND length(MIN(storeId)) > 0
           ) AS current
    FROM muse_generation_runs AS run
    JOIN muse_generation_batches AS batch ON batch.batchId = run.batchId AND batch.personId = run.personId
    WHERE run.runId = ? AND run.personId = ? AND run.kind = ? AND batch.status = 'accepted'
  `)
    .get(row.id, row.ownerId, row.modality);
  if (link?.execution === "canceled") {
    casTerminalVideoJob(sqlite, {
      jobId: row.id,
      status: "cancelled",
      from: ["queued"],
      retainHold: false,
      now,
      ttlMs: deps.ttlMs,
    });
    return "retained";
  }
  const knownId = link?.providerJobId ?? row.upstreamJobId;
  if (link && knownId && !isSynchronousJob(row.provider, row.modality)) {
    // The provider identity, if any, authorizes observation alone.
    sqlite
      .prepare(`UPDATE video_jobs SET status = 'running', upstreamJobId = ?, updatedAt = ?
      WHERE id = ? AND status = 'queued' AND (upstreamJobId IS NULL OR upstreamJobId = ?)`)
      .run(knownId, now, row.id, knownId);
    return "retained";
  }
  const interruptedPreparation =
    row.provider === "kie" &&
    row.bootToken.startsWith(GENERATION_PREPARATION_TOKEN_PREFIX) &&
    row.dispatchedAt === null &&
    row.upstreamJobId === null &&
    link?.dispatchedAt === null;
  if (
    link?.current === 1 &&
    link.execution === "waiting" &&
    link.stopRequestedAt === null &&
    row.dispatchedAt === null &&
    row.upstreamJobId === null &&
    (row.capacityHeldUntil === 0 || interruptedPreparation)
  ) {
    if (interruptedPreparation) {
      releaseGenerationMediaPreparation(sqlite, row.id, row.bootToken);
    }
    return "retained";
  }
  casUnknownVideoJob(sqlite, {
    jobId: row.id,
    status: "submission_unknown",
    from: ["queued"],
    clearArtifactOwnership: true,
    now,
    ttlMs: deps.ttlMs,
  });
  return "unknown";
}

/**
 * Runs once at boot, only for the process that holds the store owner lock, and
 * only over rows another boot token wrote. Artifacts are reconciled first, so a
 * row whose bytes are already durable is repaired to ready rather than being
 * declared unknown and thrown away (I7).
 */
export async function recoverVideoJobs(
  deps: RecoverVideoJobsDeps
): Promise<RecoveryReport> {
  const report: RecoveryReport = {
    published: [],
    reset: [],
    blocked: [],
    failed: [],
    unknown: [],
    orphanFilesRemoved: 0,
  };
  const now = deps.now();

  const rows = drizzle(deps.sqlite)
    .select()
    .from(videoJobs)
    .where(ne(videoJobs.bootToken, deps.bootToken))
    .all();

  for (const row of rows) {
    if (
      row.artifactStatus === "materializing" &&
      row.materializerToken !== null
    ) {
      const token = row.materializerToken;
      const finalPath = artifactPathFor(deps.mediaDir, row.id, token, "media");
      const tempPath = artifactPathFor(deps.mediaDir, row.id, token, "part");

      if (
        isGenerationJobLinked(deps.sqlite, row.id) ||
        parseDispatchContract(row.dispatchContract)?.endpointId ===
          MESHY_T25_ENDPOINT
      ) {
        try {
          const recovered = await recoverGenerationArtifact(deps, row);
          if (recovered === "published") {
            report.published.push(row.id);
          }
          if (recovered !== "absent") {
            continue;
          }
        } catch (cause) {
          logEvent(
            "WARNING",
            `generation artifact recovery pending ${row.id}`,
            {
              reason: getErrorMessage(cause),
            }
          );
          continue;
        }
      } else if (await deps.fileExists(finalPath)) {
        const stats = await deps.statFile(finalPath);
        const published = casPublishArtifact(deps.sqlite, {
          jobId: row.id,
          token,
          provider: row.provider,
          modality: row.modality,
          artifactPath: finalPath,
          byteLength: stats.size,
          mediaType:
            row.candidateMediaType ??
            row.mediaType ??
            "application/octet-stream",
          now,
          ttlMs: deps.ttlMs,
        });
        if (published) {
          report.published.push(row.id);
          // A file that cannot be hashed never stops the boot: it is logged,
          // and the browser's upload covers it.
          try {
            await deps.fileJobResult({
              jobId: row.id,
              path: finalPath,
              sha256: await deps.hashFile(finalPath),
            });
          } catch (cause) {
            logEvent("WARNING", `media filing skipped ${row.id}`, {
              reason: getErrorMessage(cause),
            });
          }
          continue;
        }
      }

      await deps.removeFile(tempPath).catch(() => undefined);
      if (isSynchronousJob(row.provider, row.modality)) {
        casReleaseMaterializer(deps.sqlite, {
          jobId: row.id,
          token,
          to: "missing",
          now,
        });
        casUnknownVideoJob(deps.sqlite, {
          jobId: row.id,
          status: "result_unknown",
          from: ["running", "ready", "result_unknown"],
          clearArtifactOwnership: false,
          now,
          ttlMs: deps.ttlMs,
        });
        report.unknown.push(row.id);
      } else {
        const exhausted = row.materializationAttempts >= maxAttemptsFor(row);
        casReleaseMaterializer(deps.sqlite, {
          jobId: row.id,
          token,
          to: exhausted ? "blocked" : "pending",
          now,
        });
        (exhausted ? report.blocked : report.reset).push(row.id);
      }
      continue;
    }

    if (row.status === "queued") {
      const reservation = recoverGenerationReservation(deps, row, now);
      if (reservation !== "unlinked") {
        if (reservation === "unknown") {
          report.unknown.push(row.id);
        }
        continue;
      }
      casTerminalVideoJob(deps.sqlite, {
        jobId: row.id,
        status: "failed",
        from: ["queued"],
        error: "The server restarted before this job was dispatched",
        retainHold: false,
        now,
        ttlMs: deps.ttlMs,
      });
      report.failed.push(row.id);
      continue;
    }

    if (
      row.status === "running" &&
      isSynchronousJob(row.provider, row.modality)
    ) {
      casUnknownVideoJob(deps.sqlite, {
        jobId: row.id,
        status: "result_unknown",
        from: ["running"],
        clearArtifactOwnership: true,
        now,
        ttlMs: deps.ttlMs,
      });
      report.unknown.push(row.id);
      continue;
    }

    if (row.status === "running" && row.upstreamJobId === null) {
      casUnknownVideoJob(deps.sqlite, {
        jobId: row.id,
        status: "submission_unknown",
        from: ["running"],
        clearArtifactOwnership: true,
        now,
        ttlMs: deps.ttlMs,
      });
      report.unknown.push(row.id);
      continue;
    }

    if (row.artifactStatus === "ready" && row.artifactPath !== null) {
      if (!(await deps.fileExists(row.artifactPath))) {
        deps.sqlite
          .prepare(
            `UPDATE video_jobs SET artifactStatus = 'missing', artifactPath = NULL, updatedAt = ?
             WHERE id = ? AND artifactStatus = 'ready'`
          )
          .run(now, row.id);
      }
    }
  }

  const referenced = new Set(
    deps.sqlite
      .query<{ artifactPath: string }, []>(
        "SELECT artifactPath FROM video_jobs WHERE artifactPath IS NOT NULL"
      )
      .all()
      .map((entry) => entry.artifactPath)
  );
  const live = new Set(
    deps.sqlite
      .query<{ id: string; materializerToken: string }, []>(
        "SELECT id, materializerToken FROM video_jobs WHERE materializerToken IS NOT NULL"
      )
      .all()
      .flatMap((entry) => [
        artifactPathFor(
          deps.mediaDir,
          entry.id,
          entry.materializerToken,
          "media"
        ),
        artifactPathFor(
          deps.mediaDir,
          entry.id,
          entry.materializerToken,
          "part"
        ),
      ])
  );
  for (const path of await deps.listFiles()) {
    if (!(referenced.has(path) || live.has(path))) {
      await deps.removeFile(path).catch(() => undefined);
      report.orphanFilesRemoved += 1;
    }
  }

  const orphans = deps.sqlite
    .query<{ jobId: string }, []>(
      `SELECT jobId FROM job_intents
       WHERE state = 'claimed'
         AND jobId NOT IN (SELECT id FROM video_jobs)`
    )
    .all();
  for (const orphan of orphans) {
    promoteIntentToInconsistent(deps.sqlite, orphan.jobId, now);
    console.warn(
      `muse: job intent ${orphan.jobId} has no job row; fencing it as inconsistent (store corruption)`
    );
  }

  return report;
}
