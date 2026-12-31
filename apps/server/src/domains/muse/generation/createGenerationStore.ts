import type { Database } from "bun:sqlite";
import { isDeepStrictEqual } from "node:util";
import { SAM_3D_OBJECTS_ENDPOINT } from "@splayflo/models/contracts/models/fal/sam3dObjects";
import { hasMeaningfulGenerationOutput } from "@splayflo/sync";
import {
  decodeGenerationStop,
  GENERATION_MAX_CHILDREN,
  GENERATION_MAX_SEQUENCE_CHILDREN,
  GENERATION_PROTOCOL,
  type GenerationAttentionEntry,
  type GenerationDiagnostic,
  type GenerationRunView,
  type GenerationTarget,
  generationRunNeedsAttention,
  isGenerationSequenceTag,
  MODEL3D_NO_MATCH,
  SEGMENT_IMAGE_NO_MATCH,
  summarizeGenerationRuns,
} from "@splayflo/wire";
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import {
  generationAssets,
  generationBatches,
  generationCommands,
  generationRuns,
  generationTargets,
  jobIntents,
  mediaHolders,
  users,
  videoJobs,
} from "@/core/db/schema";
import { FAL_SAM3D_NO_MASKS } from "@/core/llm/adapters/fal/constants";
import { isSynchronousJob } from "@/core/llm/isSynchronousJob";
import { KIE_STATUS_UNAVAILABLE } from "@/domains/muse/store/constants";
import { isParkedKieJob } from "@/domains/muse/store/isParkedKieJob";
import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";
import type { VideoJobRow } from "@/domains/muse/store/types";
import { isRecord } from "@/types/typeguards/isRecord";
import { isPairedGenerationMedia } from "./isPairedGenerationMedia";
import { readGenerationStoreId } from "./readGenerationStoreId";
import type { SunoHistoryTargetStatus } from "./readSunoHistoryTarget";
import {
  isRetiredSunoResult,
  isSunoGenerationOutput,
  sunoAudioCanRetrieve,
  sunoAudioNeedsAttention,
} from "./sunoRunAudio";
import type {
  GenerationAcceptance,
  GenerationActionInput,
  GenerationAdmission,
  GenerationAssetPin,
  GenerationBatchInput,
  GenerationDeliveryReceipt,
  GenerationFinalization,
  GenerationMediaResult,
  GenerationOwner,
  GenerationRecord,
  GenerationRefusalReceipt,
  GenerationResult,
  SunoRunAudio,
} from "./types";

const MAX_ATTENTION_PAGE = 100;

function admissionOf(
  batch: typeof generationBatches.$inferSelect
): GenerationAdmission {
  if (batch.status !== "refused") {
    return { batchId: batch.batchId, status: batch.status };
  }
  if (batch.refusalReceipt === null) {
    throw new Error("Generation refusal is missing its receipt");
  }
  return { batchId: batch.batchId, status: "refused", ...batch.refusalReceipt };
}

function targetColumns(target: GenerationTarget) {
  return {
    canvasId: target.canvasId,
    nodeId: target.nodeId,
    incarnationClient: target.incarnation.client,
    incarnationClock: target.incarnation.clock,
  };
}

/** The transaction and all statements use the same Bun connection. Each write
 * can also join the sync core's outer immediate transaction as a savepoint. */
export function createGenerationStore(sqlite: Database, now: () => number) {
  const db = drizzle(sqlite);
  const atomic = <T>(write: () => T): T =>
    sqlite.transaction(write).immediate();
  const isLiveResultWork = or(
    isNotNull(generationRuns.outputDecoder),
    sql`${generationRuns.diagnostic} is not 'suno_result_expired'`
  );
  const batchKey = (batchId: string) => eq(generationBatches.batchId, batchId);
  const ownedBatches = (owner: GenerationOwner) =>
    and(
      eq(generationBatches.personId, owner.personId),
      eq(generationBatches.world, owner.world)
    );
  const getBatch = (owner: GenerationOwner, batchId: string) =>
    db
      .select()
      .from(generationBatches)
      .where(and(ownedBatches(owner), batchKey(batchId)))
      .get();
  const ownerExists = (personId: string) =>
    db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, personId))
      .get() !== undefined;

  function requireOwner(personId: string) {
    if (!ownerExists(personId)) {
      throw new Error("Generation owner does not exist");
    }
  }
  const runOwner = (owner: GenerationOwner) =>
    and(
      eq(generationRuns.personId, owner.personId),
      exists(
        db
          .select({ batchId: generationBatches.batchId })
          .from(generationBatches)
          .where(
            and(
              ownedBatches(owner),
              eq(generationBatches.batchId, generationRuns.batchId)
            )
          )
      )
    );
  const runKey = (owner: GenerationOwner, runId: string) =>
    and(eq(generationRuns.runId, runId), runOwner(owner));
  const getRun = (owner: GenerationOwner, runId: string) =>
    db.select().from(generationRuns).where(runKey(owner, runId)).get();
  const targetKey = (owner: GenerationOwner, target: GenerationTarget) =>
    and(
      eq(generationTargets.personId, owner.personId),
      eq(generationTargets.world, owner.world),
      eq(generationTargets.canvasId, target.canvasId),
      eq(generationTargets.nodeId, target.nodeId),
      eq(generationTargets.incarnationClient, target.incarnation.client),
      eq(generationTargets.incarnationClock, target.incarnation.clock)
    );
  const getActiveBatchId = (owner: GenerationOwner, target: GenerationTarget) =>
    db
      .select({ id: generationTargets.activeBatchId })
      .from(generationTargets)
      .where(targetKey(owner, target))
      .get()?.id ?? null;
  const nextRevision = sql`${generationBatches.revision} + 1`;
  const touchBatch = (batchId: string) =>
    db
      .update(generationBatches)
      .set({ revision: nextRevision })
      .where(batchKey(batchId))
      .run();

  const checkExistingBatch = (owner: GenerationOwner, batchId: string) => {
    const batch = db
      .select()
      .from(generationBatches)
      .where(batchKey(batchId))
      .get();
    if (
      batch &&
      (batch.personId !== owner.personId || batch.world !== owner.world)
    ) {
      throw new Error("Generation batch identity is unavailable");
    }
    return batch;
  };

  function addPins(
    personId: string,
    batchId: string,
    pins: readonly GenerationAssetPin[]
  ) {
    for (const pin of pins) {
      const holder = db
        .select({ hash: mediaHolders.hash })
        .from(mediaHolders)
        .where(
          and(
            eq(mediaHolders.personId, personId),
            eq(mediaHolders.hash, pin.hash)
          )
        )
        .get();
      if (!holder) {
        throw new Error("Cannot pin an unowned generation asset");
      }
      db.insert(generationAssets)
        .values({ personId, batchId, ...pin })
        .onConflictDoNothing()
        .run();
    }
  }

  function batchValues(input: GenerationBatchInput) {
    const {
      batchId,
      personId,
      world,
      protocol,
      digest,
      schemaVersion,
      startedAt,
      timeZone,
    } = input;
    return {
      batchId,
      personId,
      world,
      protocol,
      digest,
      schemaVersion,
      startedAt,
      timeZone,
      kind: input.target.kind,
      ...targetColumns(input.target),
    };
  }

  function recordRefusal(
    input: GenerationBatchInput,
    refusalReceipt: GenerationRefusalReceipt
  ): GenerationAdmission {
    requireOwner(input.personId);
    db.insert(generationBatches)
      .values({ ...batchValues(input), status: "refused", refusalReceipt })
      .run();
    return { batchId: input.batchId, status: "refused", ...refusalReceipt };
  }

  function childIdsAreTaken(ids: string[]) {
    return (
      db
        .select({ id: generationRuns.runId })
        .from(generationRuns)
        .where(inArray(generationRuns.runId, ids))
        .get() !== undefined ||
      db
        .select({ id: jobIntents.jobId })
        .from(jobIntents)
        .where(inArray(jobIntents.jobId, ids))
        .get() !== undefined ||
      db
        .select({ id: videoJobs.id })
        .from(videoJobs)
        .where(inArray(videoJobs.id, ids))
        .get() !== undefined
    );
  }

  function accept(input: GenerationAcceptance): GenerationAdmission {
    return atomic(() => {
      const existing = checkExistingBatch(input, input.batchId);
      if (existing) {
        return admissionOf(existing);
      }
      requireOwner(input.personId);
      const ids = input.runs.map(({ runId }) => runId);
      if (
        ids.length < 1 ||
        ids.length > GENERATION_MAX_SEQUENCE_CHILDREN ||
        (ids.length > GENERATION_MAX_CHILDREN &&
          input.runs.some(
            ({ submission }) =>
              !(
                isRecord(submission.gen) &&
                isGenerationSequenceTag(
                  submission.gen.sequence,
                  input.target.kind
                )
              )
          )) ||
        new Set(ids).size !== ids.length ||
        input.runs.some((run, index) => run.launchIndex !== index)
      ) {
        throw new Error("Invalid generation child list");
      }
      const activeBatchId = getActiveBatchId(input, input.target);
      if (activeBatchId !== null) {
        return recordRefusal(input, {
          reason: "node_busy",
          activeBatchId,
          receipt: crypto.randomUUID(),
        });
      }
      const acceptedStoreId = readGenerationStoreId(sqlite);
      if (!acceptedStoreId) {
        throw new Error("Generation requires one current sync store identity");
      }
      if (childIdsAreTaken(ids)) {
        throw new Error("Generation child identity is unavailable");
      }
      db.insert(generationBatches)
        .values({
          ...batchValues(input),
          status: "accepted",
          phase: "queued",
          acceptedAt: now(),
          acceptedStoreId,
        })
        .run();
      db.insert(generationRuns)
        .values(
          input.runs.map(
            (run) =>
              ({
                ...run,
                batchId: input.batchId,
                personId: input.personId,
                kind: input.target.kind,
                execution: "waiting",
              }) satisfies typeof generationRuns.$inferInsert
          )
        )
        .run();
      const claim = db
        .insert(generationTargets)
        .values({
          personId: input.personId,
          world: input.world,
          ...targetColumns(input.target),
          activeBatchId: input.batchId,
        })
        .onConflictDoUpdate({
          target: [
            generationTargets.personId,
            generationTargets.world,
            generationTargets.canvasId,
            generationTargets.nodeId,
            generationTargets.incarnationClient,
            generationTargets.incarnationClock,
          ],
          set: { activeBatchId: input.batchId },
          setWhere: isNull(generationTargets.activeBatchId),
        })
        .returning({ batchId: generationTargets.activeBatchId })
        .get();
      if (claim === undefined) {
        throw new Error("Generation target slot changed during acceptance");
      }
      addPins(input.personId, input.batchId, input.pins);
      return { batchId: input.batchId, status: "accepted" };
    });
  }

  function stop(
    owner: GenerationOwner,
    batchId: string,
    proposedRunIds: readonly string[]
  ) {
    return atomic(() => {
      const batch = getBatch(owner, batchId);
      if (batch === undefined) {
        if (!ownerExists(owner.personId)) {
          return undefined;
        }
        const command = decodeGenerationStop({
          version: GENERATION_PROTOCOL,
          runIds: proposedRunIds,
        });
        const anyBatch = db
          .select({ id: generationBatches.batchId })
          .from(generationBatches)
          .where(batchKey(batchId))
          .get();
        if (
          command === null ||
          anyBatch ||
          childIdsAreTaken([...command.runIds])
        ) {
          return undefined;
        }
        const at = now();
        db.insert(generationBatches)
          .values({
            personId: owner.personId,
            world: owner.world,
            batchId,
            protocol: GENERATION_PROTOCOL,
            status: "prevented",
            stopRequestedAt: at,
          })
          .run();
        db.insert(generationRuns)
          .values(
            command.runIds.map(
              (runId, launchIndex) =>
                ({
                  runId,
                  launchIndex,
                  personId: owner.personId,
                  batchId,
                  execution: "canceled",
                  finishedAt: at,
                  delivery: "discarded",
                  deliveryReceipt: { status: "discarded", at },
                }) satisfies typeof generationRuns.$inferInsert
            )
          )
          .run();
      } else if (
        batch.status === "accepted" &&
        batch.stopRequestedAt === null &&
        batch.phase !== "finalized"
      ) {
        const at = now();
        db.update(generationBatches)
          .set({
            stopRequestedAt: at,
            phase: "stopping",
            revision: nextRevision,
          })
          .where(batchKey(batchId))
          .run();
        db.update(generationRuns)
          .set({
            execution: "canceled",
            finishedAt: at,
            delivery: "discarded",
            deliveryReceipt: { status: "discarded", at },
          })
          .where(
            and(
              eq(generationRuns.batchId, batchId),
              eq(generationRuns.personId, owner.personId),
              eq(generationRuns.execution, "waiting")
            )
          )
          .run();
      }
      return getBatch(owner, batchId);
    });
  }

  function findAction(personId: string, commandId: string) {
    return db
      .select()
      .from(generationCommands)
      .where(
        and(
          eq(generationCommands.personId, personId),
          eq(generationCommands.commandId, commandId)
        )
      )
      .get();
  }

  function matchAction(
    prior: NonNullable<ReturnType<typeof findAction>>,
    input: GenerationActionInput
  ) {
    return prior.runId === input.runId &&
      prior.batchId === input.batchId &&
      prior.action === input.action
      ? prior.reply
      : undefined;
  }

  /**
   * This CAS is the store fence shared by media and text. Task 8 must run
   * target/approval checks and the paired media capacity/dispatch CAS in
   * the caller's immediate transaction, rolling this claim back if either
   * fails. A won CAS alone does not start a provider.
   */
  function claimDispatch(
    owner: GenerationOwner,
    runId: string,
    bootToken: string,
    dispatchedAt = now()
  ): boolean {
    return atomic(() => {
      const storeId = readGenerationStoreId(sqlite);
      if (!(storeId && ownerExists(owner.personId))) {
        return false;
      }
      const claimed = db
        .update(generationRuns)
        .set({ execution: "executing", dispatchedAt, bootToken })
        .where(
          and(
            eq(generationRuns.runId, runId),
            eq(generationRuns.personId, owner.personId),
            eq(generationRuns.execution, "waiting"),
            isNull(generationRuns.dispatchedAt),
            isNull(generationRuns.bootToken),
            isNull(generationRuns.providerJobId),
            isNull(generationRuns.result),
            isNull(generationRuns.deliveryReceipt),
            isNull(generationRuns.recoveryDiagnostic),
            exists(
              db
                .select({ id: generationBatches.batchId })
                .from(generationBatches)
                .innerJoin(
                  generationTargets,
                  and(
                    eq(
                      generationTargets.activeBatchId,
                      generationBatches.batchId
                    ),
                    eq(generationTargets.personId, generationBatches.personId),
                    eq(generationTargets.world, generationBatches.world),
                    eq(generationTargets.canvasId, generationBatches.canvasId),
                    eq(generationTargets.nodeId, generationBatches.nodeId),
                    eq(
                      generationTargets.incarnationClient,
                      generationBatches.incarnationClient
                    ),
                    eq(
                      generationTargets.incarnationClock,
                      generationBatches.incarnationClock
                    )
                  )
                )
                .where(
                  and(
                    ownedBatches(owner),
                    eq(generationBatches.batchId, generationRuns.batchId),
                    eq(generationBatches.status, "accepted"),
                    inArray(generationBatches.phase, ["queued", "running"]),
                    isNull(generationBatches.stopRequestedAt),
                    eq(generationBatches.acceptedStoreId, storeId)
                  )
                )
            )
          )
        )
        .returning({ batchId: generationRuns.batchId })
        .get();
      if (!claimed) {
        return false;
      }
      db.update(generationBatches)
        .set({ phase: "running", revision: nextRevision })
        .where(batchKey(claimed.batchId))
        .run();
      return true;
    });
  }

  function sunoRecoveryActions(
    personId: string,
    run: Pick<
      typeof generationRuns.$inferSelect,
      | "runId"
      | "outputDecoder"
      | "sunoAudio"
      | "providerJobId"
      | "execution"
      | "delivery"
      | "output"
      | "diagnostic"
    >
  ) {
    if (
      run.diagnostic === "suno_result_expired" ||
      (run.sunoAudio && now() >= run.sunoAudio.deadlineAt)
    ) {
      return { canCheckAgain: false, canRetryResult: false };
    }
    if (!isSunoGenerationOutput(run.outputDecoder)) {
      return undefined;
    }
    const audio = run.sunoAudio;
    const wantsCollection =
      audio?.settled === true && sunoAudioCanRetrieve(audio, now());
    const wantsLookup = run.execution === "result_unknown";
    const job =
      run.providerJobId && (wantsLookup || wantsCollection)
        ? readVideoJob(sqlite, run.runId)
        : null;
    const paired =
      job?.modality === "audio" &&
      job.ownerId === personId &&
      job.upstreamJobId === run.providerJobId
        ? job
        : null;
    const retryCollection = wantsCollection && paired?.status === "ready";
    return {
      canCheckAgain:
        retryCollection ||
        (wantsLookup && paired !== null && isParkedKieJob(paired)),
      canRetryResult:
        retryCollection ||
        audio?.attachmentBlocked !== undefined ||
        (run.delivery === "blocked" && run.output === "ready"),
    };
  }

  function releaseDismissedPins(owner: GenerationOwner, batchId: string) {
    const batch = getBatch(owner, batchId);
    if (batch?.phase !== "finalized") {
      return;
    }
    const runs = db
      .select()
      .from(generationRuns)
      .where(and(runOwner(owner), eq(generationRuns.batchId, batchId)))
      .all();
    if (
      !runs.some(({ noticeDismissedAt }) => noticeDismissedAt !== null) ||
      runs.some(
        (run) =>
          run.deliveryReceipt === null &&
          run.noticeDismissedAt === null &&
          (generationRunNeedsAttention(run) || run.execution === "succeeded")
      )
    ) {
      return;
    }
    db.delete(generationAssets)
      .where(
        and(
          eq(generationAssets.batchId, batchId),
          eq(generationAssets.personId, owner.personId)
        )
      )
      .run();
  }

  return {
    accept,
    stop,
    claimDispatch,
    getBatch,
    getRun,
    sunoRecoveryActions(owner: GenerationOwner, runId: string) {
      const run = getRun(owner, runId);
      return run && sunoRecoveryActions(owner.personId, run);
    },
    ownerExists,
    getActiveBatchId,
    childIdsAreTaken,
    hasBatch: (batchId: string) =>
      db
        .select({ batchId: generationBatches.batchId })
        .from(generationBatches)
        .where(batchKey(batchId))
        .get() !== undefined,
    mediaOwner(world: string, runId: string): GenerationOwner | null {
      const batch = db
        .select({ personId: generationBatches.personId })
        .from(generationBatches)
        .innerJoin(
          generationRuns,
          and(
            eq(generationRuns.batchId, generationBatches.batchId),
            eq(generationRuns.personId, generationBatches.personId)
          )
        )
        .where(
          and(
            eq(generationBatches.world, world),
            eq(generationBatches.status, "accepted"),
            eq(generationRuns.runId, runId),
            inArray(generationRuns.kind, ["image", "video", "audio", "model"])
          )
        )
        .get();
      return batch ? { ...batch, world } : null;
    },
    // Observation includes surviving paired evidence across a store rotation.
    // Waiting work keeps its separate dispatch fence.
    mediaWork(world: string, work: "waiting" | "observe") {
      const storeId = work === "waiting" ? readGenerationStoreId(sqlite) : null;
      if (work === "waiting" && !storeId) {
        return [];
      }
      return db
        .select({
          runId: generationRuns.runId,
          batchId: generationRuns.batchId,
          personId: generationRuns.personId,
        })
        .from(generationRuns)
        .innerJoin(
          generationBatches,
          and(
            eq(generationBatches.batchId, generationRuns.batchId),
            eq(generationBatches.personId, generationRuns.personId)
          )
        )
        .where(
          and(
            eq(generationBatches.world, world),
            eq(generationBatches.status, "accepted"),
            inArray(generationRuns.kind, ["image", "video", "audio", "model"]),
            work === "waiting"
              ? and(
                  eq(generationRuns.execution, "waiting"),
                  eq(generationBatches.acceptedStoreId, storeId ?? ""),
                  isNull(generationBatches.stopRequestedAt),
                  inArray(generationBatches.phase, ["queued", "running"])
                )
              : or(
                  eq(generationRuns.execution, "executing"),
                  exists(
                    db
                      .select({ id: videoJobs.id })
                      .from(videoJobs)
                      .where(
                        and(
                          eq(videoJobs.id, generationRuns.runId),
                          or(
                            isNull(generationRuns.noticeDismissedAt),
                            sql`${generationRuns.diagnostic} IS NOT ${KIE_STATUS_UNAVAILABLE}`
                          ),
                          eq(videoJobs.ownerId, generationRuns.personId),
                          sql`${videoJobs.modality} = ${generationRuns.kind}`,
                          or(
                            eq(
                              videoJobs.dispatchedAt,
                              generationRuns.dispatchedAt
                            ),
                            and(
                              eq(
                                videoJobs.upstreamJobId,
                                generationRuns.providerJobId
                              ),
                              sql`length(${generationRuns.providerJobId}) > 0`
                            )
                          ),
                          or(
                            and(
                              inArray(generationRuns.execution, [
                                "submission_unknown",
                                "result_unknown",
                              ]),
                              eq(videoJobs.status, "ready"),
                              eq(videoJobs.artifactStatus, "ready"),
                              isNotNull(videoJobs.artifactPath)
                            ),
                            and(
                              eq(
                                generationRuns.execution,
                                "submission_unknown"
                              ),
                              eq(videoJobs.status, "result_unknown")
                            ),
                            and(
                              eq(generationRuns.execution, "result_unknown"),
                              eq(
                                generationRuns.diagnostic,
                                KIE_STATUS_UNAVAILABLE
                              ),
                              eq(videoJobs.provider, "kie"),
                              inArray(videoJobs.status, ["ready", "failed"]),
                              isNotNull(videoJobs.upstreamJobId)
                            )
                          )
                        )
                      )
                  )
                )
          )
        )
        .orderBy(
          asc(generationBatches.acceptedAt),
          asc(generationRuns.launchIndex)
        )
        .all();
    },
    mediaResultWork(world: string) {
      return db
        .select({
          runId: generationRuns.runId,
          personId: generationRuns.personId,
        })
        .from(generationRuns)
        .innerJoin(
          generationBatches,
          eq(generationBatches.batchId, generationRuns.batchId)
        )
        .leftJoin(videoJobs, eq(videoJobs.id, generationRuns.runId))
        .where(
          and(
            eq(generationBatches.world, world),
            eq(generationBatches.status, "accepted"),
            eq(generationBatches.personId, generationRuns.personId),
            eq(generationRuns.execution, "succeeded"),
            inArray(generationRuns.kind, ["image", "video", "audio", "model"]),
            eq(generationRuns.delivery, "pending"),
            isNull(generationRuns.deliveryReceipt),
            isNull(generationRuns.noticeDismissedAt),
            isLiveResultWork,
            or(
              and(
                sql`json_extract(${generationRuns.sunoAudio}, '$.settled') = 1`,
                eq(generationRuns.output, "pending")
              ),
              eq(generationRuns.output, "storing"),
              and(
                eq(generationRuns.kind, "model"),
                eq(generationRuns.output, "missing"),
                eq(generationRuns.diagnostic, "result_missing"),
                isNull(generationRuns.result),
                eq(videoJobs.ownerId, generationRuns.personId),
                eq(videoJobs.provider, "fal"),
                eq(videoJobs.model, SAM_3D_OBJECTS_ENDPOINT),
                eq(videoJobs.artifactStatus, "missing"),
                or(
                  eq(videoJobs.error, MODEL3D_NO_MATCH),
                  sql`instr(${videoJobs.error}, ${FAL_SAM3D_NO_MASKS}) > 0`
                )
              ),
              and(
                eq(generationRuns.output, "pending"),
                or(
                  isNull(videoJobs.id),
                  inArray(videoJobs.artifactStatus, [
                    "ready",
                    "blocked",
                    "missing",
                  ])
                )
              )
            )
          )
        )
        .all();
    },
    stoppedMediaWork(world: string) {
      return db
        .select({
          runId: generationRuns.runId,
          batchId: generationRuns.batchId,
          personId: generationRuns.personId,
          provider: videoJobs.provider,
          modality: videoJobs.modality,
          upstreamJobId: videoJobs.upstreamJobId,
        })
        .from(generationRuns)
        .innerJoin(
          generationBatches,
          and(
            eq(generationRuns.batchId, generationBatches.batchId),
            eq(generationRuns.personId, generationBatches.personId)
          )
        )
        .innerJoin(
          videoJobs,
          and(
            eq(videoJobs.id, generationRuns.runId),
            eq(videoJobs.ownerId, generationRuns.personId),
            sql`${videoJobs.modality} = ${generationRuns.kind}`
          )
        )
        .leftJoin(
          generationCommands,
          and(
            eq(generationCommands.personId, generationRuns.personId),
            eq(
              generationCommands.commandId,
              sql`'cancel:' || ${generationRuns.runId}`
            )
          )
        )
        .where(
          and(
            eq(generationBatches.world, world),
            eq(generationBatches.status, "accepted"),
            isNotNull(generationBatches.stopRequestedAt),
            isNull(generationCommands.commandId),
            sql`${generationRuns.delivery} <> 'delivered'`,
            or(
              eq(videoJobs.status, "running"),
              and(
                eq(videoJobs.status, "cancelled"),
                isNotNull(videoJobs.upstreamJobId)
              )
            )
          )
        )
        .all()
        .filter(
          ({ provider, modality, upstreamJobId }) =>
            Boolean(upstreamJobId) || isSynchronousJob(provider, modality)
        );
    },
    deliveryWork(world: string) {
      return db
        .select({
          runId: generationRuns.runId,
          personId: generationRuns.personId,
          batchId: generationRuns.batchId,
        })
        .from(generationRuns)
        .innerJoin(
          generationBatches,
          eq(generationBatches.batchId, generationRuns.batchId)
        )
        .where(
          and(
            eq(generationBatches.world, world),
            eq(generationBatches.status, "accepted"),
            eq(generationBatches.personId, generationRuns.personId),
            eq(generationRuns.execution, "succeeded"),
            eq(generationRuns.output, "ready"),
            isNull(generationRuns.noticeDismissedAt),
            isLiveResultWork,
            or(
              and(
                eq(generationRuns.delivery, "pending"),
                isNull(generationRuns.deliveryReceipt),
                or(
                  isNull(generationRuns.sunoAudio),
                  sql`json_extract(${generationRuns.sunoAudio}, '$.settled') = 1`
                )
              ),
              and(
                eq(generationRuns.delivery, "delivered"),
                sql`json_extract(${generationRuns.sunoAudio}, '$.settled') = 1`,
                sql`json_extract(${generationRuns.sunoAudio}, '$.attachmentPending') = 1`
              )
            )
          )
        )
        .all();
    },
    finalizationWork(world: string) {
      return db
        .select({
          batchId: generationBatches.batchId,
          personId: generationBatches.personId,
        })
        .from(generationBatches)
        .where(
          and(
            eq(generationBatches.world, world),
            eq(generationBatches.status, "accepted"),
            inArray(generationBatches.phase, ["running", "stopping"]),
            isNull(generationBatches.finalizationReceipt),
            sql`NOT EXISTS (
            SELECT 1 FROM muse_generation_runs AS run
            WHERE run.batchId = ${generationBatches.batchId}
              AND run.personId = ${generationBatches.personId}
              AND (run.execution IN ('waiting', 'executing') OR
                (run.execution = 'succeeded' AND (run.output IN ('pending', 'storing')
                  OR (run.output = 'ready' AND run.delivery = 'pending'))))
          )`
          )
        )
        .all();
    },
    runningMediaCount(owner: GenerationOwner, batchId: string) {
      return (
        db
          .select({ count: count() })
          .from(generationRuns)
          .where(
            and(
              runOwner(owner),
              eq(generationRuns.batchId, batchId),
              eq(generationRuns.execution, "executing"),
              inArray(generationRuns.kind, ["image", "video", "audio", "model"])
            )
          )
          .get()?.count ?? 0
      );
    },
    waitingTextWork(world: string) {
      const storeId = readGenerationStoreId(sqlite);
      if (!storeId) {
        return [];
      }
      return db
        .select({
          runId: generationRuns.runId,
          batchId: generationRuns.batchId,
          personId: generationRuns.personId,
        })
        .from(generationRuns)
        .innerJoin(
          generationBatches,
          and(
            eq(generationBatches.batchId, generationRuns.batchId),
            eq(generationBatches.personId, generationRuns.personId)
          )
        )
        .where(
          and(
            eq(generationBatches.world, world),
            eq(generationBatches.status, "accepted"),
            eq(generationBatches.acceptedStoreId, storeId),
            isNull(generationBatches.stopRequestedAt),
            inArray(generationBatches.phase, ["queued", "running"]),
            eq(generationRuns.kind, "text"),
            eq(generationRuns.execution, "waiting")
          )
        )
        .orderBy(
          asc(generationBatches.acceptedAt),
          asc(generationRuns.launchIndex)
        )
        .all();
    },
    runningTextCount(owner: GenerationOwner, batchId: string) {
      return (
        db
          .select({ count: count() })
          .from(generationRuns)
          .where(
            and(
              runOwner(owner),
              eq(generationRuns.batchId, batchId),
              eq(generationRuns.execution, "executing"),
              eq(generationRuns.kind, "text")
            )
          )
          .get()?.count ?? 0
      );
    },
    settleTextExecution(
      owner: GenerationOwner,
      runId: string,
      from: "waiting" | "executing",
      execution: "failed" | "canceled" | "result_unknown",
      diagnostic: string,
      blocked = false
    ) {
      return atomic(() => {
        const changed = db
          .update(generationRuns)
          .set({
            execution,
            diagnostic,
            finishedAt: now(),
            ...(blocked ? { output: "blocked" } : {}),
          })
          .where(
            and(
              runKey(owner, runId),
              eq(generationRuns.kind, "text"),
              eq(generationRuns.execution, from)
            )
          )
          .returning({ batchId: generationRuns.batchId })
          .get();
        if (!changed) {
          return false;
        }
        db.update(generationBatches)
          .set({
            phase: sql`CASE WHEN ${generationBatches.phase} = 'queued' THEN 'running' ELSE ${generationBatches.phase} END`,
            revision: nextRevision,
          })
          .where(batchKey(changed.batchId))
          .run();
        return true;
      });
    },
    settleMediaExecution(
      owner: GenerationOwner,
      runId: string,
      from: "waiting" | "executing" | "submission_unknown" | "result_unknown",
      execution:
        | "succeeded"
        | "failed"
        | "canceled"
        | "submission_unknown"
        | "result_unknown",
      diagnostic: string | null,
      blocked = false
    ) {
      return atomic(() => {
        const changed = db
          .update(generationRuns)
          .set({
            execution,
            diagnostic,
            ...(execution === "succeeded" ? {} : { finishedAt: now() }),
            ...(blocked ? { output: "blocked" } : {}),
          })
          .where(
            and(
              runKey(owner, runId),
              eq(generationRuns.execution, from),
              inArray(generationRuns.kind, ["image", "video", "audio", "model"])
            )
          )
          .returning({ batchId: generationRuns.batchId })
          .get();
        if (!changed) {
          return false;
        }
        db.update(generationBatches)
          .set({
            phase: sql`CASE WHEN ${generationBatches.phase} = 'queued' THEN 'running' ELSE ${generationBatches.phase} END`,
            revision: nextRevision,
          })
          .where(batchKey(changed.batchId))
          .run();
        return true;
      });
    },
    listTargetBatches: (
      owner: GenerationOwner,
      target: Omit<GenerationTarget, "kind">
    ) =>
      db
        .select()
        .from(generationBatches)
        .where(
          and(
            ownedBatches(owner),
            eq(generationBatches.status, "accepted"),
            eq(generationBatches.canvasId, target.canvasId),
            eq(generationBatches.nodeId, target.nodeId),
            eq(generationBatches.incarnationClient, target.incarnation.client),
            eq(generationBatches.incarnationClock, target.incarnation.clock)
          )
        )
        .orderBy(
          desc(generationBatches.acceptedAt),
          desc(generationBatches.batchId)
        )
        .all(),
    listProjectionTargets: (world: string) =>
      db
        .selectDistinct({
          personId: generationBatches.personId,
          canvasId: generationBatches.canvasId,
          nodeId: generationBatches.nodeId,
          client: generationBatches.incarnationClient,
          clock: generationBatches.incarnationClock,
        })
        .from(generationBatches)
        .where(
          and(
            eq(generationBatches.world, world),
            eq(generationBatches.status, "accepted")
          )
        )
        .all(),
    listRuns: (owner: GenerationOwner, batchId: string) =>
      db
        .select()
        .from(generationRuns)
        .where(and(runOwner(owner), eq(generationRuns.batchId, batchId)))
        .orderBy(asc(generationRuns.launchIndex))
        .all(),
    refuse(
      input: GenerationBatchInput,
      reason: Exclude<GenerationRefusalReceipt["reason"], "node_busy">,
      diagnostic?: GenerationDiagnostic
    ) {
      return atomic(() => {
        const existing = checkExistingBatch(input, input.batchId);
        return existing
          ? admissionOf(existing)
          : recordRefusal(input, {
              reason,
              receipt: crypto.randomUUID(),
              ...(reason === "invalid_submission" && diagnostic
                ? { diagnostic }
                : {}),
            });
      });
    },
    recordProviderJob(
      owner: GenerationOwner,
      runId: string,
      providerJobId: string
    ) {
      return atomic(() => {
        const changed = db
          .update(generationRuns)
          .set({ providerJobId })
          .where(
            and(
              runKey(owner, runId),
              inArray(generationRuns.execution, [
                "executing",
                "submission_unknown",
                "result_unknown",
              ]),
              isNull(generationRuns.providerJobId)
            )
          )
          .returning({ batchId: generationRuns.batchId })
          .get();
        if (!changed) {
          return false;
        }
        touchBatch(changed.batchId);
        return true;
      });
    },
    stageResult(
      owner: GenerationOwner,
      runId: string,
      result: GenerationResult,
      auxiliary: readonly string[] = []
    ) {
      return atomic(() => {
        const run = getRun(owner, runId);
        if (!run || (run.kind === "text") !== (result.kind === "text")) {
          return false;
        }
        const batch = getBatch(owner, run.batchId);
        if (
          !batch ||
          (result.kind === "text" && batch.stopRequestedAt !== null)
        ) {
          return false;
        }
        const changed = db
          .update(generationRuns)
          .set({
            result,
            output: "ready",
            execution: "succeeded",
            finishedAt: now(),
          })
          .where(
            and(
              runKey(owner, runId),
              isNull(generationRuns.result),
              isNull(generationRuns.deliveryReceipt),
              inArray(generationRuns.execution, [
                "executing",
                "submission_unknown",
                "result_unknown",
              ])
            )
          )
          .returning({ runId: generationRuns.runId })
          .get();
        if (changed === undefined) {
          return false;
        }
        if (result.kind === "media") {
          addPins(owner.personId, run.batchId, [
            { hash: result.hash, role: "output" },
            ...auxiliary.map(
              (hash) =>
                ({ hash, role: "auxiliary" }) satisfies GenerationAssetPin
            ),
          ]);
        }
        touchBatch(run.batchId);
        return true;
      });
    },
    /** Checkpoint a collection transition against the accepted audio row. */
    updateSunoAudio(
      owner: GenerationOwner,
      runId: string,
      observed: SunoRunAudio | null,
      updated: SunoRunAudio,
      pin?: GenerationAssetPin
    ) {
      return atomic(() => {
        const run = getRun(owner, runId);
        if (
          run?.execution !== "succeeded" ||
          run.providerJobId !== updated.taskId ||
          run.noticeDismissedAt !== null ||
          !isSunoGenerationOutput(run.outputDecoder) ||
          !isDeepStrictEqual(run.sunoAudio, observed)
        ) {
          return false;
        }
        db.update(generationRuns)
          .set({ sunoAudio: updated, finishedAt: run.finishedAt ?? now() })
          .where(runKey(owner, runId))
          .run();
        if (pin) {
          addPins(owner.personId, run.batchId, [pin]);
        }
        if (updated.settled && !observed?.settled) {
          sqlite
            .prepare(`
            UPDATE video_jobs
            SET artifactStatus = 'blocked', nextMaterializationAt = NULL, updatedAt = ?
            WHERE id = ? AND ownerId = ? AND upstreamJobId = ?
              AND status = 'ready' AND artifactStatus = 'pending'
          `)
            .run(now(), runId, owner.personId, updated.taskId);
        }
        if (updated.settled || observed === null) {
          touchBatch(run.batchId);
        }
        return true;
      });
    },
    prepareSunoAudio(owner: GenerationOwner, runId: string) {
      return atomic(() => {
        const run = getRun(owner, runId);
        const audio = run?.sunoAudio;
        if (
          run?.execution !== "succeeded" ||
          !audio?.settled ||
          run.deliveryReceipt !== null ||
          run.noticeDismissedAt !== null ||
          !isSunoGenerationOutput(run.outputDecoder)
        ) {
          return false;
        }
        const takeSet = audio.takeSet;
        const primary = takeSet?.slots.find((slot) => slot.status === "ready");
        if (!primary || primary.status !== "ready" || !takeSet) {
          const diagnostic = audio.diagnostic ?? "suno_result_unavailable";
          if (run.output === "blocked" && run.diagnostic === diagnostic) {
            return false;
          }
          db.update(generationRuns)
            .set({ output: "blocked", diagnostic })
            .where(runKey(owner, runId))
            .run();
        } else {
          const { media, trackId } = primary;
          db.update(generationRuns)
            .set({
              sunoAudio: {
                ...audio,
                takeSet: { ...takeSet, primaryTrackId: trackId },
              },
              result: { kind: "media", hash: media.assetId, descriptor: media },
              output: "ready",
              diagnostic: audio.diagnostic ?? null,
            })
            .where(runKey(owner, runId))
            .run();
          addPins(owner.personId, run.batchId, [
            { hash: media.assetId, role: "output" },
          ]);
        }
        touchBatch(run.batchId);
        return true;
      });
    },
    reopenSunoAudio(
      owner: GenerationOwner,
      runId: string,
      job: VideoJobRow | null
    ) {
      return atomic(() => {
        const run = getRun(owner, runId);
        if (
          run?.execution !== "succeeded" ||
          run.noticeDismissedAt !== null ||
          !isSunoGenerationOutput(run.outputDecoder)
        ) {
          return { changed: false, watch: false };
        }
        const audio = run.sunoAudio;
        const retryDelivery =
          run.output === "ready" &&
          run.delivery === "blocked" &&
          audio !== null &&
          now() < audio.deadlineAt;
        const retryAttachment =
          audio?.attachmentBlocked !== undefined && now() < audio.deadlineAt;
        const retryCollection =
          audio?.settled === true &&
          sunoAudioCanRetrieve(audio, now()) &&
          job?.status === "ready" &&
          job.upstreamJobId === audio.taskId &&
          isPairedGenerationMedia(run, job);
        if (!(retryCollection || retryDelivery || retryAttachment)) {
          return { changed: false, watch: false };
        }
        if (retryCollection) {
          sqlite
            .prepare(`
            UPDATE video_jobs
               SET artifactStatus = 'pending', nextMaterializationAt = NULL, updatedAt = ?
             WHERE id = ? AND ownerId = ? AND upstreamJobId = ? AND status = 'ready'
          `)
            .run(now(), runId, owner.personId, audio.taskId);
        }
        const pendingAttachment: SunoRunAudio | undefined =
          audio && retryAttachment
            ? {
                ...audio,
                attachmentBlocked: undefined,
                attachmentPending: true,
              }
            : undefined;
        db.update(generationRuns)
          .set({
            ...(audio && retryCollection
              ? {
                  sunoAudio: {
                    ...audio,
                    attachmentBlocked: undefined,
                    attempts: 0,
                    nextAttemptAt: null,
                    settled: false,
                  },
                  ...(run.deliveryReceipt === null &&
                  (run.delivery === "pending" || retryDelivery)
                    ? { output: "pending", result: null }
                    : {}),
                }
              : pendingAttachment
                ? { sunoAudio: pendingAttachment }
                : {}),
            ...(retryDelivery ? { delivery: "pending" } : {}),
          })
          .where(runKey(owner, runId))
          .run();
        touchBatch(run.batchId);
        return { changed: true, watch: retryCollection };
      });
    },
    pinResultAssets(
      owner: GenerationOwner,
      runId: string,
      hash: string,
      pins: readonly GenerationAssetPin[]
    ) {
      return atomic(() => {
        const run = getRun(owner, runId);
        if (
          run?.result?.kind !== "media" ||
          run.result.hash !== hash ||
          isRetiredSunoResult(run) ||
          run.deliveryReceipt !== null ||
          run.noticeDismissedAt !== null
        ) {
          return false;
        }
        addPins(owner.personId, run.batchId, pins);
        return true;
      });
    },
    settleMediaNoMatch(
      owner: GenerationOwner,
      runId: string,
      diagnostic: typeof SEGMENT_IMAGE_NO_MATCH | typeof MODEL3D_NO_MATCH
    ) {
      return atomic(() => {
        const run = getRun(owner, runId);
        if (
          run?.execution !== "succeeded" ||
          run.delivery !== "pending" ||
          run.deliveryReceipt !== null ||
          run.result !== null ||
          run.noticeDismissedAt !== null ||
          (diagnostic === SEGMENT_IMAGE_NO_MATCH
            ? run.recipe?.segmentImage !== true
            : run.kind !== "model")
        ) {
          return false;
        }
        // An older run may already have an attention receipt. Preserve its
        // outcome while clearing the obsolete recovery notice.
        const finalized = getBatch(owner, run.batchId)?.phase === "finalized";
        db.update(generationRuns)
          .set(
            finalized
              ? { output: "missing", diagnostic, noticeDismissedAt: now() }
              : {
                  execution: "failed",
                  output: "pending",
                  diagnostic,
                  finishedAt: now(),
                }
          )
          .where(runKey(owner, runId))
          .run();
        touchBatch(run.batchId);
        return true;
      });
    },
    updateMediaPreparation(
      owner: GenerationOwner,
      runId: string,
      hash: string | null,
      outcome:
        | {
            output: "ready";
            descriptor: GenerationRecord;
            candidates?: GenerationMediaResult["candidates"];
            segmentCutout?: GenerationMediaResult["segmentCutout"];
          }
        | { output: "blocked" | "missing" | "invalid"; diagnostic: string }
    ) {
      return atomic(() => {
        const run = getRun(owner, runId);
        if (
          !run ||
          run.kind === "text" ||
          isRetiredSunoResult(run) ||
          run.execution !== "succeeded" ||
          run.deliveryReceipt !== null ||
          run.noticeDismissedAt !== null ||
          run.output === "ready" ||
          run.output === "invalid" ||
          (run.result?.kind === "media" ? run.result.hash : null) !== hash
        ) {
          return false;
        }
        const result = run.result;
        if (outcome.output === "ready" && result?.kind !== "media") {
          return false;
        }
        const updated =
          outcome.output === "ready" && result?.kind === "media"
            ? {
                ...result,
                descriptor: outcome.descriptor,
                ...(outcome.candidates
                  ? { candidates: outcome.candidates }
                  : {}),
                ...(outcome.segmentCutout
                  ? { segmentCutout: outcome.segmentCutout }
                  : {}),
              }
            : result;
        const diagnostic =
          outcome.output === "ready" ? run.diagnostic : outcome.diagnostic;
        if (run.output === outcome.output && run.diagnostic === diagnostic) {
          return false;
        }
        db.update(generationRuns)
          .set({ output: outcome.output, result: updated, diagnostic })
          .where(runKey(owner, runId))
          .run();
        touchBatch(run.batchId);
        return true;
      });
    },
    readAction(owner: GenerationOwner, input: GenerationActionInput) {
      if (getRun(owner, input.runId)?.batchId !== input.batchId) {
        return undefined;
      }
      const prior = findAction(owner.personId, input.commandId);
      return prior && matchAction(prior, input);
    },
    recordAction(
      owner: GenerationOwner,
      input: GenerationActionInput,
      decide: () => GenerationRecord
    ) {
      return atomic(() => {
        const run = getRun(owner, input.runId);
        if (run?.batchId !== input.batchId) {
          return undefined;
        }
        const prior = findAction(owner.personId, input.commandId);
        if (prior) {
          return matchAction(prior, input);
        }
        const reply = decide();
        db.insert(generationCommands)
          .values({
            ...input,
            personId: owner.personId,
            reply,
            recordedAt: now(),
          })
          .run();
        return reply;
      });
    },
    reopenResult(
      owner: GenerationOwner,
      runId: string,
      job: VideoJobRow | null
    ) {
      return atomic(() => {
        const run = getRun(owner, runId);
        if (
          run?.execution !== "succeeded" ||
          run.deliveryReceipt !== null ||
          run.noticeDismissedAt !== null
        ) {
          return false;
        }
        if (run.output === "ready" && run.delivery === "blocked") {
          db.update(generationRuns)
            .set({ delivery: "pending" })
            .where(runKey(owner, runId))
            .run();
        } else if (
          run.kind !== "text" &&
          (run.output === "blocked" || run.output === "missing") &&
          run.delivery === "pending" &&
          (run.result?.kind === "media" || job?.status === "ready")
        ) {
          if (job?.status === "ready" && job.artifactStatus === "blocked") {
            sqlite
              .prepare(`
              UPDATE video_jobs
              SET artifactStatus = 'pending', materializationAttempts = 0,
                  nextMaterializationAt = NULL, updatedAt = ?
              WHERE id = ? AND ownerId = ? AND status = 'ready' AND artifactStatus = 'blocked'
            `)
              .run(now(), runId, owner.personId);
          }
          db.update(generationRuns)
            .set({
              output: run.result?.kind === "media" ? "storing" : "pending",
            })
            .where(runKey(owner, runId))
            .run();
        } else {
          return false;
        }
        touchBatch(run.batchId);
        return true;
      });
    },
    dismissAttention(owner: GenerationOwner, runId: string) {
      return atomic(() => {
        const run = getRun(owner, runId);
        const hasPendingRecoveryNotice =
          run?.execution === "succeeded" &&
          run.delivery === "pending" &&
          (run.diagnostic !== null || run.recoveryDiagnostic !== null) &&
          getBatch(owner, run.batchId)?.finalizationReceipt?.outcome ===
            "attention";
        if (
          !run ||
          run.noticeDismissedAt !== null ||
          !(
            generationRunNeedsAttention(run) ||
            hasPendingRecoveryNotice ||
            sunoAudioNeedsAttention(run.sunoAudio) ||
            run.diagnostic === "suno_result_expired"
          )
        ) {
          return false;
        }
        db.update(generationRuns)
          .set({
            noticeDismissedAt: now(),
            // Stop History delivery while keeping the finalized attention
            // outcome readable by clients using the existing wire format.
            ...(hasPendingRecoveryNotice
              ? { delivery: "blocked" }
              : run.sunoAudio && run.output === "pending"
                ? {
                    output: "blocked",
                    diagnostic:
                      run.sunoAudio.diagnostic ?? "suno_result_unavailable",
                  }
                : {}),
          })
          .where(runKey(owner, runId))
          .run();
        if (run.sunoAudio && run.providerJobId) {
          sqlite
            .prepare(`
            UPDATE video_jobs SET artifactStatus = 'blocked', nextMaterializationAt = NULL
             WHERE id = ? AND ownerId = ? AND upstreamJobId = ?
               AND status = 'ready' AND artifactStatus = 'pending'
          `)
            .run(runId, owner.personId, run.providerJobId);
        }
        touchBatch(run.batchId);
        releaseDismissedPins(owner, run.batchId);
        return true;
      });
    },
    recordDelivery(
      owner: GenerationOwner,
      runId: string,
      receipt: GenerationDeliveryReceipt
    ) {
      if (
        receipt.status === "delivered" &&
        (receipt.versionId !== runId ||
          !Number.isSafeInteger(receipt.number) ||
          receipt.number <= 0)
      ) {
        return false;
      }
      return atomic(() => {
        if (receipt.status !== "discarded") {
          const run = getRun(owner, runId);
          if (!run || run.execution !== "succeeded" || run.output !== "ready") {
            return false;
          }
          if (run.kind === "text") {
            const result = run.result;
            if (
              result?.kind !== "text" ||
              typeof result.text !== "string" ||
              hasMeaningfulGenerationOutput(result) !==
                (receipt.status === "delivered")
            ) {
              return false;
            }
          } else if (receipt.status === "empty") {
            return false;
          }
        }
        const changed = db
          .update(generationRuns)
          .set({
            delivery: receipt.status,
            deliveryReceipt: { ...receipt, at: now() },
          })
          .where(
            and(
              runKey(owner, runId),
              isNull(generationRuns.deliveryReceipt),
              receipt.status === "discarded"
                ? inArray(generationRuns.execution, [
                    "succeeded",
                    "failed",
                    "canceled",
                    "submission_unknown",
                    "result_unknown",
                  ])
                : undefined
            )
          )
          .returning({ batchId: generationRuns.batchId })
          .get();
        if (!changed) {
          return false;
        }
        touchBatch(changed.batchId);
        releaseDismissedPins(owner, changed.batchId);
        return true;
      });
    },
    blockDelivery(
      owner: GenerationOwner,
      runId: string,
      delivery: "blocked" | "target_gone",
      diagnostic: string
    ) {
      return atomic(() => {
        const run = getRun(owner, runId);
        if (
          !run ||
          run.deliveryReceipt !== null ||
          run.noticeDismissedAt !== null ||
          !(run.delivery === "pending" || run.delivery === "blocked") ||
          (run.delivery === delivery && run.diagnostic === diagnostic)
        ) {
          return false;
        }
        db.update(generationRuns)
          .set({ delivery, diagnostic })
          .where(runKey(owner, runId))
          .run();
        touchBatch(run.batchId);
        return true;
      });
    },
    finalize(
      owner: GenerationOwner,
      batchId: string,
      receipt: GenerationFinalization
    ) {
      return atomic(() => {
        const rows = db
          .select({
            runId: generationRuns.runId,
            execution: generationRuns.execution,
            output: generationRuns.output,
            delivery: generationRuns.delivery,
            noticeDismissedAt: generationRuns.noticeDismissedAt,
            result: generationRuns.result,
            deliveryReceipt: generationRuns.deliveryReceipt,
          })
          .from(generationRuns)
          .where(and(eq(generationRuns.batchId, batchId), runOwner(owner)))
          .all();
        const summary = summarizeGenerationRuns(
          rows.map(
            (run) =>
              ({
                ...run,
                ...(run.result?.kind === "media"
                  ? { resultHash: run.result.hash }
                  : {}),
                ...(run.deliveryReceipt?.status === "delivered"
                  ? {
                      history: {
                        versionId: run.deliveryReceipt.versionId,
                        number: run.deliveryReceipt.number,
                      },
                    }
                  : {}),
                notice: generationRunNeedsAttention(run)
                  ? run.noticeDismissedAt === null
                    ? "open"
                    : "dismissed"
                  : "none",
              }) satisfies Pick<
                GenerationRunView,
                | "execution"
                | "output"
                | "delivery"
                | "notice"
                | "resultHash"
                | "history"
              >
          ),
          "finalized",
          getBatch(owner, batchId)?.kind ?? null
        );
        if (
          summary?.outcome !== receipt.outcome ||
          rows.some(
            (run) =>
              run.execution === "succeeded" &&
              (run.output === "pending" || run.output === "storing")
          ) ||
          (receipt.cursorRunId !== null &&
            !rows.some(
              (run) =>
                run.runId === receipt.cursorRunId &&
                run.delivery === "delivered"
            ))
        ) {
          return false;
        }
        const changed = db
          .update(generationBatches)
          .set({
            phase: "finalized",
            finalizationReceipt: { ...receipt, at: now() },
            revision: nextRevision,
          })
          .where(
            and(
              ownedBatches(owner),
              batchKey(batchId),
              eq(generationBatches.status, "accepted"),
              isNull(generationBatches.finalizationReceipt)
            )
          )
          .returning({ batchId: generationBatches.batchId })
          .get();
        if (changed === undefined) {
          return false;
        }
        db.update(generationTargets)
          .set({ activeBatchId: null })
          .where(
            and(
              eq(generationTargets.activeBatchId, batchId),
              eq(generationTargets.personId, owner.personId),
              eq(generationTargets.world, owner.world)
            )
          )
          .run();
        releaseDismissedPins(owner, batchId);
        return true;
      });
    },
    listAttention(
      owner: GenerationOwner,
      afterRunId: string | null,
      limit: number,
      audioTargetStatus?: (
        batchId: string,
        versionId: string
      ) => SunoHistoryTargetStatus,
      includeSuno = true
    ) {
      const pageSize = Math.min(
        Number.isSafeInteger(limit) && limit > 0 ? limit : 0,
        MAX_ATTENTION_PAGE
      );
      const rows = db
        .select({
          batchId: generationRuns.batchId,
          runId: generationRuns.runId,
          execution: generationRuns.execution,
          output: generationRuns.output,
          delivery: generationRuns.delivery,
          diagnostic: generationRuns.diagnostic,
          recoveryDiagnostic: generationRuns.recoveryDiagnostic,
          providerJobId: generationRuns.providerJobId,
          outputDecoder: generationRuns.outputDecoder,
          sunoAudio: generationRuns.sunoAudio,
          deliveryReceipt: generationRuns.deliveryReceipt,
        })
        .from(generationRuns)
        .where(
          and(
            runOwner(owner),
            afterRunId === null
              ? undefined
              : gt(generationRuns.runId, afterRunId),
            isNull(generationRuns.noticeDismissedAt),
            or(
              and(
                isNull(generationRuns.deliveryReceipt),
                or(
                  inArray(generationRuns.execution, [
                    "submission_unknown",
                    "result_unknown",
                  ]),
                  inArray(generationRuns.output, [
                    "blocked",
                    "invalid",
                    "missing",
                  ]),
                  inArray(generationRuns.delivery, ["blocked", "target_gone"])
                )
              ),
              isNotNull(generationRuns.sunoAudio),
              eq(generationRuns.diagnostic, "suno_result_expired")
            )
          )
        )
        .orderBy(asc(generationRuns.runId));
      const entries: GenerationAttentionEntry[] = [];
      // A paid run may remain visible after delivery when its original node
      // or version is removed. Apply that check before advancing the cursor.
      let cursor = 0;
      while (entries.length <= pageSize) {
        const window = rows.limit(MAX_ATTENTION_PAGE).offset(cursor).all();
        for (const {
          providerJobId,
          outputDecoder,
          sunoAudio,
          deliveryReceipt,
          ...row
        } of window) {
          const suno = isSunoGenerationOutput(outputDecoder);
          if (
            !includeSuno &&
            (suno ||
              sunoAudio !== null ||
              row.diagnostic === "suno_result_expired")
          ) {
            continue;
          }
          const targetStatus =
            deliveryReceipt?.status === "delivered" && sunoAudio !== null
              ? audioTargetStatus?.(row.batchId, deliveryReceipt.versionId)
              : undefined;
          const expired = sunoAudio !== null && now() >= sunoAudio.deadlineAt;
          if (expired && targetStatus === "version_gone") {
            continue;
          }
          const targetGone =
            ((suno || sunoAudio) && row.delivery === "target_gone") ||
            sunoAudio?.targetGone ||
            targetStatus === "gone" ||
            targetStatus === "version_gone";
          const expiredNotice =
            row.diagnostic === "suno_result_expired" &&
            (sunoAudio === null ||
              deliveryReceipt === null ||
              sunoAudioNeedsAttention(sunoAudio));
          const notice =
            deliveryReceipt === null && generationRunNeedsAttention(row);
          if (
            !(
              notice ||
              expiredNotice ||
              targetGone ||
              targetStatus === "unreadable" ||
              (sunoAudio &&
                (sunoAudio.settled || deliveryReceipt) &&
                sunoAudioNeedsAttention(sunoAudio))
            )
          ) {
            continue;
          }
          const audioTakes =
            sunoAudio?.takeSet ??
            (sunoAudio?.manifestIssues?.length
              ? {
                  taskId: sunoAudio.taskId,
                  primaryTrackId: null,
                  slots: sunoAudio.manifestIssues.map(({ position, kind }) => ({
                    position,
                    title: `Take ${position}`,
                    trackId: null,
                    status: "invalid" satisfies "invalid",
                    diagnostic: kind,
                  })),
                }
              : undefined);
          entries.push({
            ...row,
            diagnostic:
              expired &&
              sunoAudio.takeSet?.slots.some(({ status }) => status !== "ready")
                ? "suno_result_expired"
                : targetGone
                  ? "target_gone"
                  : targetStatus === "unreadable"
                    ? "history_unreadable"
                    : expired
                      ? "suno_result_expired"
                      : (sunoAudio?.attachmentBlocked ??
                        sunoAudio?.diagnostic ??
                        row.diagnostic),
            ...sunoRecoveryActions(owner.personId, {
              ...row,
              providerJobId,
              outputDecoder,
              sunoAudio,
            }),
            ...(audioTakes ? { audioTakes } : {}),
          });
          if (entries.length > pageSize) {
            break;
          }
        }
        if (window.length < MAX_ATTENTION_PAGE) {
          break;
        }
        cursor += window.length;
      }
      const more = entries.length > pageSize;
      if (more) {
        entries.pop();
      }
      return { entries, next: more ? (entries.at(-1)?.runId ?? null) : null };
    },
    isPinned(personId: string, hash: string) {
      return (
        db
          .select({ hash: generationAssets.hash })
          .from(generationAssets)
          .where(
            and(
              eq(generationAssets.personId, personId),
              eq(generationAssets.hash, hash)
            )
          )
          .get() !== undefined
      );
    },
    pinnedHashes(personId: string) {
      return db
        .selectDistinct({ hash: generationAssets.hash })
        .from(generationAssets)
        .where(eq(generationAssets.personId, personId))
        .orderBy(asc(generationAssets.hash))
        .all()
        .map(({ hash }) => hash);
    },
  };
}
