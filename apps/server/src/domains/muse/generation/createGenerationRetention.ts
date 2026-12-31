import type { Database } from "bun:sqlite";
import { isDeepStrictEqual } from "node:util";
import type { GenerationAudioTakeSet } from "@splayflo/sync";
import { generationRunNeedsAttention } from "@splayflo/wire";
import { and, eq, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import {
  generationAssets,
  generationBatches,
  generationCommands,
  generationRuns,
  mediaFiles,
  mediaHolders,
  videoJobs,
} from "@/core/db/schema";
import { isSynchronousJob } from "@/core/llm/isSynchronousJob";
import { TERMINAL_ROW_TTL_MS } from "@/domains/muse/store/constants";
import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";
import { generationPinsNeededByRuns } from "./generationPinsNeededByRuns";
import { isPairedGenerationMedia } from "./isPairedGenerationMedia";
import type {
  SunoHistoryTargetReader,
  SunoHistoryTargetStatus,
} from "./readSunoHistoryTarget";
import { isRetiredSunoResult, sunoAudioNeedsAttention } from "./sunoRunAudio";
import type { SunoRunAudio } from "./types";

type Run = typeof generationRuns.$inferSelect;
type Batch = typeof generationBatches.$inferSelect;

function resolvedBefore(
  run: Run,
  batch: Batch,
  cutoff: number,
  now: number,
  preserveOwnerFallback = true
): boolean {
  const finalizedAt = batch.finalizationReceipt?.at;
  if (
    batch.phase !== "finalized" ||
    typeof finalizedAt !== "number" ||
    run.execution === "waiting" ||
    run.execution === "executing"
  ) {
    return false;
  }
  if (run.sunoAudio && run.noticeDismissedAt === null) {
    if (
      !run.sunoAudio.settled ||
      (run.sunoAudio.deadlineAt > now &&
        (preserveOwnerFallback ||
          run.deliveryReceipt === null ||
          sunoAudioNeedsAttention(run.sunoAudio)))
    ) {
      return false;
    }
  } else if (
    run.deliveryReceipt === null &&
    run.noticeDismissedAt === null &&
    (run.execution === "succeeded" || generationRunNeedsAttention(run))
  ) {
    return false;
  }
  return (
    Math.max(
      finalizedAt,
      run.finishedAt ?? finalizedAt,
      run.deliveryReceipt?.at ?? finalizedAt,
      run.noticeDismissedAt ?? finalizedAt
    ) <= cutoff
  );
}

/** Generation-specific checks for the legacy collector's write transaction. */
export function createGenerationRetention(
  sqlite: Database,
  now: number,
  readSunoTarget?: SunoHistoryTargetReader
) {
  if (
    !sqlite
      .query(
        "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'muse_generation_runs'"
      )
      .get()
  ) {
    return null;
  }
  const db = drizzle(sqlite);
  const cutoff = now - TERMINAL_ROW_TTL_MS;
  const batchForRun = and(
    eq(generationBatches.batchId, generationRuns.batchId),
    eq(generationBatches.personId, generationRuns.personId)
  );
  const ownerBatchKey = (batch: Batch) =>
    and(
      eq(generationRuns.batchId, batch.batchId),
      eq(generationRuns.personId, batch.personId)
    );
  const expiredSuno = sql`json_extract(${generationRuns.sunoAudio}, '$.deadlineAt') <= ${now}
    and json_extract(${generationRuns.sunoAudio}, '$.settled') = 1`;

  function localSunoFallback(
    run: Run,
    status: SunoHistoryTargetStatus | undefined
  ): SunoRunAudio | null {
    const audio = run.sunoAudio;
    if (
      !audio?.takeSet ||
      run.noticeDismissedAt !== null ||
      status === "version_gone" ||
      (run.deliveryReceipt !== null &&
        status === "present" &&
        !sunoAudioNeedsAttention(audio))
    ) {
      return null;
    }
    const { taskId, deadlineAt, takeSet } = audio;
    const slots = takeSet.slots.map(
      (slot): GenerationAudioTakeSet["slots"][number] => {
        if (slot.status !== "ready") {
          return slot.status === "pending"
            ? {
                ...slot,
                status: "unavailable",
                diagnostic: "suno_result_expired",
              }
            : slot;
        }
        const { media, ...slotInfo } = slot;
        const local = db
          .select({ hash: mediaHolders.hash })
          .from(mediaHolders)
          .innerJoin(mediaFiles, eq(mediaFiles.hash, mediaHolders.hash))
          .where(
            and(
              eq(mediaHolders.personId, run.personId),
              eq(mediaHolders.hash, media.assetId),
              eq(mediaFiles.byteLength, media.size),
              eq(mediaFiles.mediaType, media.mime)
            )
          )
          .get();
        return local
          ? slot
          : {
              ...slotInfo,
              status: "unavailable",
              diagnostic: "result_unreadable",
            };
      }
    );
    if (!slots.some(({ status: slotStatus }) => slotStatus === "ready")) {
      return null;
    }
    const primaryTrackId = slots.some(
      (slot) =>
        slot.status === "ready" && slot.trackId === takeSet.primaryTrackId
    )
      ? takeSet.primaryTrackId
      : null;
    return {
      taskId,
      deadlineAt,
      attempts: 0,
      nextAttemptAt: null,
      downloadedBytes: 0,
      settled: true,
      takeSet: { taskId, primaryTrackId, slots },
      ...(audio.attachmentPending ? { attachmentPending: true } : {}),
      ...(audio.attachmentBlocked
        ? { attachmentBlocked: audio.attachmentBlocked }
        : {}),
    };
  }

  function retainJob(jobId: string): boolean {
    const linked = db
      .select({ run: generationRuns, batch: generationBatches })
      .from(generationRuns)
      .innerJoin(generationBatches, batchForRun)
      .innerJoin(
        videoJobs,
        and(
          eq(videoJobs.id, generationRuns.runId),
          eq(videoJobs.ownerId, generationRuns.personId),
          sql`${videoJobs.modality} = ${generationRuns.kind}`
        )
      )
      .where(
        and(
          eq(generationRuns.runId, jobId),
          eq(generationBatches.status, "accepted")
        )
      )
      .get();
    if (linked === undefined) {
      return false;
    }
    const { run, batch } = linked;
    if (!resolvedBefore(run, batch, cutoff, now, false)) {
      return true;
    }

    // A failed cancel can leave a terminal legacy row with the remote ID
    // still needed on restart. Stop's public receipt alone cannot settle it.
    const job = readVideoJob(sqlite, jobId);
    if (
      batch.stopRequestedAt === null ||
      job === null ||
      !isPairedGenerationMedia(run, job) ||
      !(
        (job.status === "running" &&
          (job.upstreamJobId ||
            isSynchronousJob(job.provider, job.modality))) ||
        (job.status === "cancelled" && job.upstreamJobId)
      )
    ) {
      return false;
    }
    const cancel = db
      .select({ reply: generationCommands.reply })
      .from(generationCommands)
      .where(
        and(
          eq(generationCommands.personId, run.personId),
          eq(generationCommands.batchId, run.batchId),
          eq(generationCommands.runId, run.runId),
          eq(generationCommands.commandId, `cancel:${run.runId}`),
          sql`${generationCommands.action} = 'cancel-upstream'`
        )
      )
      .get();
    return cancel?.reply.status !== "settled";
  }

  function collectPayloads(): string[] {
    const clearStages: string[] = [];
    // The bound History read owns its transaction. Both passes are synchronous.
    const targets = new Map<string, SunoHistoryTargetStatus>();
    for (const { run, batch } of db
      .select({ run: generationRuns, batch: generationBatches })
      .from(generationRuns)
      .innerJoin(generationBatches, batchForRun)
      .where(
        and(
          eq(generationBatches.status, "accepted"),
          eq(generationBatches.phase, "finalized"),
          sql`${generationRuns.noticeDismissedAt} is null`,
          expiredSuno
        )
      )
      .all()) {
      if (
        run.deliveryReceipt?.status === "delivered" &&
        run.sunoAudio?.takeSet?.slots.some(({ status }) => status === "ready")
      ) {
        targets.set(
          run.runId,
          readSunoTarget?.(
            batch,
            batch.batchId,
            run.deliveryReceipt.versionId
          ) ?? "unreadable"
        );
      }
    }
    sqlite
      .transaction(() => {
        const batches = db
          .select()
          .from(generationBatches)
          .where(
            and(
              eq(generationBatches.status, "accepted"),
              eq(generationBatches.phase, "finalized"),
              or(
                sql`json_extract(${generationBatches.finalizationReceipt}, '$.at') <= ${cutoff}`,
                sql`exists (select 1 from ${generationRuns} where ${batchForRun}
                  and ${expiredSuno})`
              ),
              or(
                sql`exists (select 1 from ${generationAssets}
                where ${generationAssets.batchId} = ${generationBatches.batchId}
                and ${generationAssets.personId} = ${generationBatches.personId})`,
                sql`exists (select 1 from ${generationRuns} where ${batchForRun}
                and (${generationRuns.recipeVersion} is not null
                  or ${generationRuns.submission} is not null
                  or ${generationRuns.recipe} is not null
                  or ${generationRuns.acceptedProvenance} is not null
                  or ${generationRuns.outputDecoder} is not null
                  or ${generationRuns.sunoAudio} is not null))`
              )
            )
          )
          .all();
        for (const batch of batches) {
          const runs = db
            .select()
            .from(generationRuns)
            .where(ownerBatchKey(batch))
            .all();
          const retainedRuns: Run[] = [];
          const fallbackHashes = new Set<string>();
          for (const run of runs) {
            const job = db
              .select({ id: videoJobs.id })
              .from(videoJobs)
              .where(
                and(
                  eq(videoJobs.id, run.runId),
                  eq(videoJobs.ownerId, run.personId)
                )
              )
              .get();
            const expired =
              run.sunoAudio?.settled === true &&
              run.sunoAudio.deadlineAt <= now;
            if (
              !expired &&
              (job !== undefined || !resolvedBefore(run, batch, cutoff, now))
            ) {
              retainedRuns.push(run);
              continue;
            }
            if (
              run.submission === null &&
              run.recipeVersion === null &&
              run.recipe === null &&
              run.acceptedProvenance === null &&
              run.outputDecoder === null &&
              run.sunoAudio === null &&
              (run.result === null ||
                (run.result.kind === "media" &&
                  run.result.artifact === undefined &&
                  run.result.descriptor === undefined &&
                  run.result.candidates === undefined))
            ) {
              continue;
            }
            const retired = isRetiredSunoResult(run);
            if (run.sunoAudio !== null && !retired) {
              clearStages.push(run.runId);
            }
            const target = targets.get(run.runId);
            const fallback = expired ? localSunoFallback(run, target) : null;
            for (const slot of fallback?.takeSet?.slots ?? []) {
              if (slot.status === "ready") {
                fallbackHashes.add(slot.media.assetId);
              }
            }
            const expiredSuno =
              expired &&
              target !== "version_gone" &&
              (run.deliveryReceipt === null ||
                sunoAudioNeedsAttention(run.sunoAudio)) &&
              run.noticeDismissedAt === null;
            if (
              retired &&
              fallback &&
              isDeepStrictEqual(fallback, run.sunoAudio)
            ) {
              continue;
            }
            db.update(generationRuns)
              .set({
                submission: null,
                recipeVersion: null,
                recipe: null,
                acceptedProvenance: null,
                outputDecoder: null,
                sunoAudio: fallback,
                ...(expiredSuno || fallback
                  ? { diagnostic: "suno_result_expired" }
                  : retired
                    ? { diagnostic: null }
                    : {}),
                result:
                  run.result?.kind === "media"
                    ? { kind: "media", hash: run.result.hash }
                    : null,
              })
              .where(eq(generationRuns.runId, run.runId))
              .run();
          }
          const batchPins = and(
            eq(generationAssets.batchId, batch.batchId),
            eq(generationAssets.personId, batch.personId)
          );
          const needsPin = generationPinsNeededByRuns(retainedRuns);
          for (const pin of db
            .select()
            .from(generationAssets)
            .where(batchPins)
            .all()) {
            if (
              !(
                needsPin(pin) ||
                ((pin.role === "output" || pin.role === "auxiliary") &&
                  fallbackHashes.has(pin.hash))
              )
            ) {
              db.delete(generationAssets)
                .where(
                  and(
                    batchPins,
                    eq(generationAssets.hash, pin.hash),
                    eq(generationAssets.role, pin.role)
                  )
                )
                .run();
            }
          }
        }
      })
      .immediate();
    return clearStages;
  }

  return { retainJob, collectPayloads };
}
