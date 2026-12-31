import type { Database } from "bun:sqlite";
import { open } from "node:fs/promises";
import type { ContractRegistry } from "@splayflo/models";
import { MESHY_T25_ENDPOINT } from "@splayflo/models/contracts/models/fal/meshyT25";
import { isSunoAudioModelRef } from "@splayflo/models/contracts/models/kie/sunoAudio";
import {
  isClientJobId,
  isModel3dDiagnostic,
  type JobModality,
  MODEL3D_NO_MATCH,
  modalityOfJobId,
  model3dDiagnosticMessage,
} from "@splayflo/wire";
import { checkAccess } from "@/core/auth/checkAccess";
import type { Person } from "@/core/auth/types";
import { admitOperation } from "@/core/llm/contracts/admitOperation";
import type { ContractProviderInput } from "@/core/llm/contracts/types";
import type { LlmImageJobProvider } from "@/core/llm/imageJobs/types";
import { isSynchronousJob } from "@/core/llm/isSynchronousJob";
import type { ProviderId } from "@/core/llm/provider";
import type { ImageWarning } from "@/core/llm/types";
import type { LlmVideoProvider } from "@/core/llm/video/types";
import { logEvent } from "@/core/logEvent";
import type { MediaStore } from "@/domains/muse/media/types";
import { isParkedKieJob } from "@/domains/muse/store/isParkedKieJob";
import { parseAcceptedProvenance } from "@/domains/muse/store/parseAcceptedProvenance";
import { RESULT_SAVING_ERROR } from "@/domains/muse/watcher/constants";
import { getErrorMessage } from "@/utils/getErrorMessage";
import type {
  MaterializeArtifactDeps,
  MaterializeArtifactResult,
} from "../artifacts/materializeArtifact";
import { meshyArtifactValidator } from "../artifacts/meshyArtifactValidator";
import type { FileJobResult } from "../media/types";
import {
  GATEWAY_MATERIALIZATION_ATTEMPTS,
  TERMINAL_ROW_TTL_MS,
  UPSTREAM_STATUS_TIMEOUT_MS,
} from "../store/constants";
import { parseDispatchContract } from "../store/parseDispatchContract";
import { parseStoredWarnings } from "../store/parseStoredWarnings";
import { casTerminalVideoJob } from "../store/sql/casTerminalVideoJob";
import { casUnknownVideoJob } from "../store/sql/casUnknownVideoJob";
import type { ClaimVideoJobResult } from "../store/sql/claimVideoJob";
import { claimVideoJob } from "../store/sql/claimVideoJob";
import { isGenerationJobLinked } from "../store/sql/isGenerationJobLinked";
import { promoteIntentToInconsistent } from "../store/sql/promoteIntentToInconsistent";
import { readJobIntent } from "../store/sql/readJobIntent";
import { readVideoJob } from "../store/sql/readVideoJob";
import { recordJobHostCost } from "../store/sql/recordJobHostCost";
import { releaseCancelledHold } from "../store/sql/releaseCancelledHold";
import { writeCancelIntent } from "../store/sql/writeCancelIntent";
import type { IntentState, VideoJobRow } from "../store/types";
import { applyUpstreamStatus } from "./applyUpstreamStatus";
import {
  type DispatchVideoJobDeps,
  dispatchVideoJob,
} from "./dispatchVideoJob";
import type { MaskCandidatesOutcome } from "./maskCandidatesSchema";
import { persistMaskCandidates } from "./persistMaskCandidates";
import { readUpstreamStatus } from "./readUpstreamStatus";
import {
  type ResolveLegacyResult,
  resolveLegacyVideoJob,
} from "./resolveLegacyVideoJob";
import type { ResolvedVideoHost } from "./resolveVideoHost";
import { runMaterialization } from "./runMaterialization";
import type {
  JobCaller,
  JobSubmitInput,
  VideoCancelOutcome,
  VideoJobService,
  VideoJobStatusResponse,
  VideoResultOutcome,
  VideoStatusOutcome,
  VideoSubmitServiceOutcome,
} from "./types";

export type VideoJobServiceDeps = {
  /** The approved contracts a new submit is admitted against; there is no other path in. */
  registryFor: () => Promise<ContractRegistry>;
  sqlite: Database;
  mediaDir: string;
  media?: MediaStore;
  bootToken: string;
  now: () => number;
  /** Live capacity holds allowed per kind. Mock rows count for neither. */
  limits: Record<JobModality, number>;
  holdMs: number;
  ttlMs?: number;
  /** Bound on each upstream status read; `UPSTREAM_STATUS_TIMEOUT_MS` by default. */
  statusTimeoutMs?: number;
  resolveHost: (model: string, mock: boolean | undefined) => ResolvedVideoHost;
  /** The handler for a row's host and kind: always the row's, never the active host (I10). */
  portFor: (
    provider: ProviderId,
    modality: JobModality
  ) => LlmVideoProvider | LlmImageJobProvider;
  materialize: (args: {
    jobId: string;
    token: string;
    stream: ReadableStream<Uint8Array>;
    mediaType: string;
    signal: AbortSignal;
    validate?: MaterializeArtifactDeps["validate"];
  }) => Promise<MaterializeArtifactResult>;
  removeFile: (path: string) => Promise<void>;
  /** Files each synchronous result it saves in the media store, before its ring. */
  fileJobResult: FileJobResult;
  /** Rings the job's owner's streams; called after every status write. */
  announce: (jobId: string) => void;
  /** Hands a row to the watcher (a host id recorded, an adoption, an unsaved file). */
  watch: (jobId: string) => void;
  capacityChanged?: () => void;
};

type RunningTask = { controller: AbortController; done: Promise<void> };
export type GenerationVideoDispatch = {
  dispatchGeneration: (job: {
    jobId: string;
    modality: JobModality;
    provider: ProviderId;
    accepted: ContractProviderInput["accepted"];
    hooks: NonNullable<DispatchVideoJobDeps["generation"]>;
  }) => Promise<boolean>;
  cancelGeneration?: (jobId: string, ownerId: string) => Promise<boolean>;
  stopGenerationPreparation?: (jobId: string) => void;
  watchGenerationResult?: (jobId: string) => void;
};

export function createVideoJobService(
  deps: VideoJobServiceDeps
): VideoJobService & GenerationVideoDispatch {
  const ttlMs = deps.ttlMs ?? TERMINAL_ROW_TTL_MS;
  const statusTimeoutMs = deps.statusTimeoutMs ?? UPSTREAM_STATUS_TIMEOUT_MS;
  const tasks = new Map<string, RunningTask>();
  let acceptingWork = true;

  async function dispatchGeneration(
    job: Parameters<GenerationVideoDispatch["dispatchGeneration"]>[0]
  ): Promise<boolean> {
    if (!acceptingWork || tasks.has(job.jobId)) {
      return false;
    }
    const { jobId, modality, provider, accepted, hooks } = job;
    const port = deps.portFor(provider, modality);
    const controller = new AbortController();
    let claimed = false;
    const done = dispatchVideoJob({
      sqlite: deps.sqlite,
      jobId,
      modality,
      provider,
      port,
      input: { kind: "contract", accepted },
      generation: {
        ...hooks,
        claim() {
          claimed = hooks.claim();
          return claimed;
        },
      },
      signal: controller.signal,
      now: deps.now,
      ttlMs,
      announce: deps.announce,
      watch: deps.watch,
      onGatewayBytes: (bytes, mediaType, warnings) =>
        publishGatewayBytes(
          jobId,
          provider,
          modality,
          bytes,
          mediaType,
          warnings,
          controller.signal
        ),
    }).catch((error: unknown) => {
      if (!claimed) {
        throw error;
      }
      const current = readVideoJob(deps.sqlite, jobId);
      if (
        current?.artifactStatus === "materializing" &&
        current.materializerToken !== null
      ) {
        logEvent("WARNING", `generation artifact publication pending ${jobId}`);
        deps.watch(jobId);
        return;
      }
      const remoteIdentity = port.kind === "remote" && current?.upstreamJobId;
      const changed =
        !remoteIdentity &&
        casUnknownVideoJob(deps.sqlite, {
          jobId,
          status:
            port.kind === "remote" ? "submission_unknown" : "result_unknown",
          from: ["running"],
          clearArtifactOwnership: true,
          now: deps.now(),
          ttlMs,
        });
      if (changed) {
        deps.announce(jobId);
      }
      logEvent("ERROR", `generation port interrupted ${jobId}`);
    });
    const tracked = done.finally(() => tasks.delete(jobId));
    tasks.set(jobId, { controller, done: tracked });
    await tracked;
    return claimed;
  }

  async function submit(
    jobId: string,
    input: JobSubmitInput,
    caller: JobCaller
  ): Promise<VideoSubmitServiceOutcome> {
    if (!isClientJobId(jobId)) {
      return {
        ok: false,
        code: "rejected",
        reason: "invalid_request",
        error: "A submitted job id must be vj_<uuid> or ij_<uuid>",
      };
    }
    if (!acceptingWork) {
      return {
        ok: false,
        code: "retryable",
        reason: "capacity",
        error: "The server is shutting down",
      };
    }

    // A known id answers from the store alone, before any host, catalog or
    // capability check: a resend must find its job even after its host's key
    // is removed or its model retired (I9). This runs whatever the id's
    // prefix, so a tombstoned image id stays `prevented`.
    const known = await observeKnownSubmit(jobId, caller.person);
    if (known !== undefined) {
      return known;
    }
    // A new job's id prefix must name the submitted kind.
    if (modalityOfJobId(jobId) !== input.modality) {
      return {
        ok: false,
        code: "rejected",
        reason: "invalid_request",
        error: "The job id's prefix does not match the job's kind",
      };
    }

    if (
      isSunoAudioModelRef(input.model) ||
      (input.version === 2 && isSunoAudioModelRef(input.manifest.modelRef))
    ) {
      return {
        ok: false,
        code: "rejected",
        reason: "invalid_request",
        error: "Suno audio requires server-owned generation",
      };
    }
    const host = deps.resolveHost(input.model, input.mock);
    if (!host.ok) {
      return {
        ok: false,
        code: "rejected",
        reason: "invalid_request",
        error: host.error,
      };
    }

    const provider: ProviderId = host.provider;

    const registry = await deps.registryFor();
    if (
      input.manifest.modelRef !== input.model ||
      input.manifest.mock !== input.mock ||
      input.manifest.outputModality !== input.modality
    ) {
      return {
        ok: false,
        code: "rejected",
        reason: "invalid_request",
        error: "Submission does not match its operation",
      };
    }
    const admitted = await admitOperation({
      registry,
      manifest: input.manifest,
      files: input.files,
      videos: input.videos,
      person: caller.person,
      hostAvailable: host.ok,
    });
    if (!admitted.ok) {
      return admitted;
    }
    const accepted = admitted.accepted;

    const encoded = accepted.encoded;
    const savesDispatchContract =
      encoded.kind === "fal-json" ||
      encoded.kind === "kie-image-json" ||
      encoded.kind === "kie-video-json";
    const claimed = claimVideoJob(deps.sqlite, {
      jobId,
      modality: input.modality,
      provider,
      model: host.modelId,
      ownerId: caller.person.id,
      app: caller.app,
      now: deps.now(),
      bootToken: deps.bootToken,
      maxConcurrent: deps.limits[input.modality],
      holdMs: deps.holdMs,
      ...(savesDispatchContract
        ? {
            accepted: accepted.provenance,
            dispatchContract: {
              version: 1,
              endpointId: encoded.endpointId,
              output: accepted.contract.output,
            },
          }
        : {}),
    });

    if (claimed.outcome !== "created") {
      return toSubmitOutcome(jobId, claimed, input.modality, caller.person);
    }

    const controller = new AbortController();
    let done: Promise<void>;
    try {
      done = dispatchVideoJob({
        sqlite: deps.sqlite,
        jobId,
        provider,
        modality: input.modality,
        port: deps.portFor(provider, input.modality),
        input: { kind: "contract", accepted },
        beforeDispatch: async () => {
          const current = await deps.registryFor();
          const operation = current.lookup(
            input.model,
            accepted.manifest.operationId
          );
          return (
            operation?.approval.state === "approved" &&
            operation.fingerprint === accepted.contract.fingerprint &&
            operation.revision === accepted.contract.revision
          );
        },
        signal: controller.signal,
        now: deps.now,
        ttlMs,
        announce: deps.announce,
        watch: deps.watch,
        onGatewayBytes: async (bytes, mediaType, warnings) =>
          await publishGatewayBytes(
            jobId,
            provider,
            input.modality,
            bytes,
            mediaType,
            warnings,
            controller.signal
          ),
      });
    } catch (cause) {
      failRow(
        jobId,
        cause instanceof Error ? cause.message : "Dispatch could not start"
      );
      return {
        ok: true,
        jobId,
        disposition: "created",
        accepted: accepted.provenance,
      };
    }

    tasks.set(jobId, {
      controller,
      done: done.finally(() => tasks.delete(jobId)),
    });
    return {
      ok: true,
      jobId,
      disposition: "created",
      ...(accepted === undefined ? {} : { accepted: accepted.provenance }),
    };
  }

  async function status(
    jobId: string,
    person: Person
  ): Promise<VideoStatusOutcome> {
    const resolved = await resolveJob(jobId, person);
    if (resolved.kind !== "row") {
      return toStatusFailure(resolved);
    }
    // Legacy clients Check again with an owned status read. Linked jobs
    // rearm observation through the generation action instead.
    if (
      isParkedKieJob(resolved.row) &&
      !isGenerationJobLinked(deps.sqlite, jobId)
    ) {
      deps.watch(jobId);
    }
    return { ok: true, status: toStatusResponse(resolved.row) };
  }

  async function maskCandidates(
    jobId: string,
    person: Person
  ): Promise<MaskCandidatesOutcome> {
    const resolved = await resolveJob(jobId, person);
    if (resolved.kind !== "row") {
      return { ok: false, code: "missing", error: "No such job" };
    }
    if (resolved.row.status !== "ready") {
      return {
        ok: false,
        code: "not_ready",
        error: "Mask collection is not ready",
      };
    }
    const port = deps.portFor(resolved.row.provider, resolved.row.modality);
    const media = deps.media;
    if (port.kind !== "remote" || !media) {
      return {
        ok: false,
        code: "unsupported",
        error: "This host has no retained mask collection",
      };
    }
    try {
      return await persistMaskCandidates({
        row: resolved.row,
        port,
        media,
        dir: deps.mediaDir,
        signal: AbortSignal.timeout(120_000),
      });
    } catch (cause) {
      return { ok: false, code: "retryable", error: getErrorMessage(cause) };
    }
  }

  async function result(
    jobId: string,
    options: { retry: boolean; person: Person }
  ): Promise<VideoResultOutcome> {
    const resolved = await resolveJob(jobId, options.person);
    if (resolved.kind !== "row") {
      return toResultFailure(resolved);
    }
    // After the owner check, so another person's `?retry=1` resets nothing.
    const retry = options.retry && !isGenerationJobLinked(deps.sqlite, jobId);
    if (retry) {
      deps.sqlite
        .prepare(
          `UPDATE video_jobs
           SET artifactStatus = 'pending', materializationAttempts = 0,
               nextMaterializationAt = NULL, updatedAt = ?
           WHERE id = ? AND artifactStatus = 'blocked'`
        )
        .run(deps.now(), jobId);
    }
    const row = retry
      ? (readVideoJob(deps.sqlite, jobId) ?? resolved.row)
      : resolved.row;

    if (row.status !== "ready") {
      return {
        ok: false,
        code: "not_ready",
        status: row.status,
        ...(parseAcceptedProvenance(row.acceptedProvenance)
          ? {
              accepted:
                parseAcceptedProvenance(row.acceptedProvenance) ?? undefined,
            }
          : {}),
        error: "The job is not ready for download",
      };
    }

    if (row.artifactStatus === "ready" && row.artifactPath !== null) {
      try {
        const handle = await open(row.artifactPath, "r");
        try {
          const refreshed = readVideoJob(deps.sqlite, jobId);
          if (
            refreshed === null ||
            refreshed.artifactStatus !== "ready" ||
            refreshed.artifactPath !== row.artifactPath
          ) {
            return {
              ok: false,
              code: "retryable",
              error: "The artifact changed during open",
            };
          }
          const stats = await handle.stat();
          return {
            ok: true,
            path: row.artifactPath,
            byteLength: stats.size,
            mediaType: row.mediaType ?? "application/octet-stream",
            provider: row.provider,
          };
        } finally {
          await handle.close();
        }
      } catch {
        return {
          ok: false,
          code: "retryable",
          error: "The artifact file could not be opened",
        };
      }
    }

    if (row.artifactStatus === "missing") {
      return {
        ok: false,
        code: "artifact_missing",
        error: "The provider no longer holds this artifact",
      };
    }

    if (row.artifactStatus === "blocked") {
      return {
        ok: false,
        code: "artifact_blocked",
        error: "Materialization is blocked; use retry to reset",
      };
    }

    if (
      !isSynchronousJob(row.provider, row.modality) &&
      (row.artifactStatus === "pending" ||
        row.artifactStatus === "materializing")
    ) {
      // The watcher is the only saver of a queued host's file.
      deps.watch(jobId);
      return {
        ok: false,
        code: "retryable",
        error: RESULT_SAVING_ERROR,
        retryAfterMs: 1000,
      };
    }

    // Only a synchronous row is left here: its dispatch task writes the bytes.
    if (row.artifactStatus === "materializing") {
      const refreshed = readVideoJob(deps.sqlite, jobId);
      const backoff = refreshed?.nextMaterializationAt;
      const retryAfterMs =
        backoff !== null && backoff !== undefined && backoff > deps.now()
          ? backoff - deps.now()
          : 1000;
      return {
        ok: false,
        code: "retryable",
        error: "Materialization in progress",
        retryAfterMs,
      };
    }

    return {
      ok: false,
      code: "retryable",
      error: "Artifact not ready",
      retryAfterMs: 1000,
    };
  }

  async function cancel(
    jobId: string,
    person: Person
  ): Promise<VideoCancelOutcome> {
    if (isGenerationJobLinked(deps.sqlite, jobId)) {
      return { outcome: "missing" };
    }
    const intent = readJobIntent(deps.sqlite, jobId);
    if (intent === null) {
      // A tombstone for an id with no row, as before accounts: job ids are
      // random UUIDs, so a tombstone nobody owns blocks nobody.
      if (isClientJobId(jobId)) {
        writeCancelIntent(deps.sqlite, jobId, deps.now());
        return { outcome: "prevented" };
      }
      const resolved = await resolveJob(jobId, person);
      if (resolved.kind !== "row") {
        return toCancelFailure(resolved);
      }
      return cancelAndRelease(resolved.row);
    }
    if (intent.state === "cancelled") {
      return { outcome: "prevented" };
    }
    if (intent.state === "inconsistent") {
      return { outcome: "store_inconsistent" };
    }
    const row = readVideoJob(deps.sqlite, jobId);
    if (row === null) {
      promoteIntentToInconsistent(deps.sqlite, jobId, deps.now());
      return { outcome: "store_inconsistent" };
    }
    if (!checkAccess(person, { kind: "job", ownerId: row.ownerId })) {
      return { outcome: "missing" };
    }
    return cancelAndRelease(row);
  }

  async function shutdown(): Promise<void> {
    acceptingWork = false;
    for (const [, task] of tasks) {
      task.controller.abort();
    }
    await Promise.allSettled(
      [...tasks.values()].map((task) =>
        Promise.race([
          task.done,
          new Promise<void>((resolve) => {
            if (task.controller.signal.aborted) {
              resolve();
              return;
            }
            task.controller.signal.addEventListener("abort", () => resolve(), {
              once: true,
            });
          }),
        ])
      )
    );
    const stranded = deps.sqlite
      .query<
        Pick<
          VideoJobRow,
          | "id"
          | "provider"
          | "modality"
          | "upstreamJobId"
          | "artifactStatus"
          | "materializerToken"
        >,
        []
      >(
        "SELECT id, provider, modality, upstreamJobId, artifactStatus, materializerToken FROM video_jobs WHERE status = 'running'"
      )
      .all();
    for (const row of stranded) {
      const synchronous = isSynchronousJob(row.provider, row.modality);
      if (!synchronous && row.upstreamJobId !== null) {
        continue;
      }
      const retainMaterializer =
        synchronous &&
        row.artifactStatus === "materializing" &&
        row.materializerToken !== null &&
        isGenerationJobLinked(deps.sqlite, row.id);
      casUnknownVideoJob(deps.sqlite, {
        jobId: row.id,
        status: synchronous ? "result_unknown" : "submission_unknown",
        from: ["running"],
        clearArtifactOwnership: !retainMaterializer,
        now: deps.now(),
        ttlMs,
      });
    }
    const queued = deps.sqlite
      .query<{ id: string }, []>(
        "SELECT id FROM video_jobs WHERE status = 'queued'"
      )
      .all();
    for (const row of queued) {
      if (!isGenerationJobLinked(deps.sqlite, row.id)) {
        failRow(row.id, "The server shut down before this job was dispatched");
      }
    }
  }

  /**
   * The row for `jobId` when `person` may see it; otherwise the answer an
   * unknown id gets. Adopting a legacy id asks OpenRouter with the server's
   * key and writes a row with no owner, so only an admin may cause it.
   */
  async function resolveJob(
    jobId: string,
    person: Person
  ): Promise<ResolveLegacyResult> {
    const intent = readJobIntent(deps.sqlite, jobId);
    if (intent === null) {
      if (isClientJobId(jobId) || !checkAccess(person, { kind: "admin" })) {
        return { kind: "missing" };
      }
      const adopted = await resolveLegacyVideoJob({
        sqlite: deps.sqlite,
        jobId,
        // Only unprefixed legacy ids reach this; PUT accepts client-minted ids only, so no fal row does.
        port: deps.portFor("openrouter", "video"),
        now: deps.now,
        bootToken: deps.bootToken,
        holdMs: deps.holdMs,
        ttlMs,
        statusTimeoutMs,
      });
      if (adopted.kind === "row") {
        // The watcher drops a row it has nothing to do with.
        deps.watch(jobId);
      }
      return adopted;
    }
    if (intent.state === "cancelled") {
      return { kind: "prevented" };
    }
    if (intent.state === "inconsistent") {
      return { kind: "store_inconsistent" };
    }
    const row = readVideoJob(deps.sqlite, jobId);
    if (row === null) {
      promoteIntentToInconsistent(deps.sqlite, jobId, deps.now());
      return { kind: "store_inconsistent" };
    }
    return checkAccess(person, { kind: "job", ownerId: row.ownerId })
      ? { kind: "row", row }
      : { kind: "missing" };
  }

  async function publishGatewayBytes(
    jobId: string,
    provider: ProviderId,
    modality: JobModality,
    bytes: Uint8Array,
    mediaType: string,
    warnings: readonly ImageWarning[] | undefined,
    signal: AbortSignal
  ): Promise<void> {
    for (
      let attempt = 0;
      attempt < GATEWAY_MATERIALIZATION_ATTEMPTS;
      attempt += 1
    ) {
      const row = readVideoJob(deps.sqlite, jobId);
      if (row === null || row.artifactStatus === "ready") {
        return;
      }
      const outcome = await runMaterialization({
        sqlite: deps.sqlite,
        mediaDir: deps.mediaDir,
        jobId,
        provider,
        modality,
        warnings,
        maxAttempts: GATEWAY_MATERIALIZATION_ATTEMPTS,
        attemptsSoFar: row.materializationAttempts,
        now: deps.now,
        ttlMs,
        validate: meshyArtifactValidator(row),
        openSource: async () => ({
          ok: true,
          stream: new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(bytes);
              controller.close();
            },
          }),
          mediaType,
          contentLength: bytes.byteLength,
        }),
        materialize: (args) =>
          deps.materialize({
            jobId,
            ...args,
            signal: AbortSignal.any([signal, args.signal]),
          }),
        removeFile: deps.removeFile,
        fileJobResult: deps.fileJobResult,
      });
      if (outcome.outcome === "published" || outcome.outcome === "lost_claim") {
        return;
      }
      if (outcome.outcome === "failed") {
        casTerminalVideoJob(deps.sqlite, {
          jobId,
          status: "failed",
          from: ["running", "ready"],
          error: outcome.error,
          retainHold: false,
          now: deps.now(),
          ttlMs,
        });
        return;
      }
      if (signal.aborted) {
        break;
      }
    }
    casUnknownVideoJob(deps.sqlite, {
      jobId,
      status: "result_unknown",
      from: ["running", "result_unknown"],
      clearArtifactOwnership: true,
      now: deps.now(),
      ttlMs,
    });
  }

  /**
   * The store's answer for an id it already holds. Intent and row are written
   * in one transaction, so a claimed intent without its row is corruption:
   * the fence is promoted, never removed (§4).
   */
  function knownClaim(jobId: string, state: IntentState): ClaimVideoJobResult {
    if (state === "cancelled") {
      return { outcome: "prevented" };
    }
    if (state === "inconsistent") {
      return { outcome: "store_inconsistent" };
    }
    const row = readVideoJob(deps.sqlite, jobId);
    if (row === null) {
      promoteIntentToInconsistent(deps.sqlite, jobId, deps.now());
      return { outcome: "store_inconsistent" };
    }
    return { outcome: "existing", row };
  }

  function toSubmitOutcome(
    jobId: string,
    claimed: ClaimVideoJobResult,
    modality: JobModality,
    person: Person
  ): VideoSubmitServiceOutcome {
    // A PUT of someone else's id answers as if there were no job.
    if (
      claimed.outcome === "existing" &&
      !checkAccess(person, { kind: "job", ownerId: claimed.row.ownerId })
    ) {
      return { ok: false, code: "missing", error: "No such job" };
    }
    if (claimed.outcome === "existing" || claimed.outcome === "created") {
      return {
        ok: true,
        jobId,
        disposition: claimed.outcome,
        ...(parseAcceptedProvenance(claimed.row.acceptedProvenance)
          ? {
              accepted:
                parseAcceptedProvenance(claimed.row.acceptedProvenance) ??
                undefined,
            }
          : {}),
      };
    }
    if (claimed.outcome === "prevented") {
      return {
        ok: false,
        code: "prevented",
        error: "This job was cancelled before it started",
      };
    }
    if (claimed.outcome === "store_inconsistent") {
      return {
        ok: false,
        code: "store_inconsistent",
        error: "The job store holds an intent with no job; this id is fenced",
      };
    }
    return {
      ok: false,
      code: "retryable",
      reason: "capacity",
      error: `Too many running ${modality} jobs`,
      retryAfterMs: 30_000,
    };
  }

  function failRow(jobId: string, error: string): void {
    const changed = casTerminalVideoJob(deps.sqlite, {
      jobId,
      status: "failed",
      from: ["queued"],
      error,
      retainHold: false,
      now: deps.now(),
      ttlMs,
    });
    if (changed) {
      deps.capacityChanged?.();
    }
  }

  function toStatusResponse(row: VideoJobRow): VideoJobStatusResponse {
    const meshy =
      parseDispatchContract(row.dispatchContract)?.endpointId ===
      MESHY_T25_ENDPOINT;
    const error =
      row.error === null
        ? undefined
        : (meshy && row.status === "failed") || row.error === MODEL3D_NO_MATCH
          ? model3dDiagnosticMessage(
              isModel3dDiagnostic(row.error)
                ? row.error
                : "model3d_provider_failed"
            )
          : row.error;
    const warnings =
      row.status === "ready" ? parseStoredWarnings(row.warnings) : undefined;
    const saving =
      row.status === "ready" &&
      !isSynchronousJob(row.provider, row.modality) &&
      (row.artifactStatus === "pending" ||
        row.artifactStatus === "materializing");
    return {
      status: row.status,
      ...(parseAcceptedProvenance(row.acceptedProvenance)
        ? {
            accepted:
              parseAcceptedProvenance(row.acceptedProvenance) ?? undefined,
          }
        : {}),
      ...(error === undefined ? {} : { error }),
      ...(warnings === undefined ? {} : { warnings }),
      ...(saving ? { saving: true } : {}),
    };
  }

  function toStatusFailure(
    resolved: Exclude<ResolveLegacyResult, { kind: "row" }>
  ): VideoStatusOutcome {
    if (resolved.kind === "retryable") {
      return {
        ok: false,
        code: "retryable",
        error: resolved.error,
        ...(resolved.retryAfterMs === undefined
          ? {}
          : { retryAfterMs: resolved.retryAfterMs }),
      };
    }
    const messages = {
      missing: "No such job",
      prevented: "This job was cancelled before it started",
      store_inconsistent: "The job store is inconsistent for this id",
    } satisfies Record<string, string>;
    return { ok: false, code: resolved.kind, error: messages[resolved.kind] };
  }

  function toResultFailure(
    resolved: Exclude<ResolveLegacyResult, { kind: "row" }>
  ): VideoResultOutcome {
    if (resolved.kind === "retryable") {
      return {
        ok: false,
        code: "retryable",
        error: resolved.error,
        ...(resolved.retryAfterMs === undefined
          ? {}
          : { retryAfterMs: resolved.retryAfterMs }),
      };
    }
    const code =
      resolved.kind === "missing"
        ? "job_missing"
        : resolved.kind === "prevented"
          ? "prevented"
          : "store_inconsistent";
    const messages = {
      job_missing: "No such job",
      prevented: "This job was cancelled before it started",
      store_inconsistent: "The job store is inconsistent for this id",
    } satisfies Record<string, string>;
    return { ok: false, code, error: messages[code] };
  }

  function toCancelFailure(
    resolved: Exclude<ResolveLegacyResult, { kind: "row" }>
  ): VideoCancelOutcome {
    if (resolved.kind === "retryable") {
      return {
        outcome: "retryable",
        error: resolved.error,
        ...(resolved.retryAfterMs === undefined
          ? {}
          : { retryAfterMs: resolved.retryAfterMs }),
      };
    }
    return { outcome: resolved.kind };
  }

  function terminalStatusOf(jobId: string): "ready" | "failed" | "cancelled" {
    const row = readVideoJob(deps.sqlite, jobId);
    if (
      row === null ||
      (row.status !== "ready" &&
        row.status !== "failed" &&
        row.status !== "cancelled")
    ) {
      throw new Error(`Expected terminal status for ${jobId}`);
    }
    return row.status;
  }

  /** Best effort: the CAS already decided the outcome, so a failure only logs. */
  function cancelUpstream(row: VideoJobRow): void {
    if (row.upstreamJobId === null) {
      return;
    }
    const port = deps.portFor(row.provider, row.modality);
    if (port.kind !== "remote" || port.cancel === undefined) {
      return;
    }
    port
      .cancel(
        row.upstreamJobId,
        AbortSignal.timeout(statusTimeoutMs),
        parseDispatchContract(row.dispatchContract)?.endpointId
      )
      .catch((cause: unknown) => {
        console.warn("muse: upstream cancel failed", row.id, cause);
      });
  }

  async function cancelAndRelease(
    row: VideoJobRow
  ): Promise<VideoCancelOutcome> {
    // Kie offers local Stop. A dispatched task may still finish and bill.
    if (row.provider === "kie") {
      return cancelRow(row);
    }
    if (
      row.modality === "image" &&
      row.status === "running" &&
      row.upstreamJobId !== null &&
      !isSynchronousJob(row.provider, row.modality)
    ) {
      return await cancelQueuedImage(row, row.upstreamJobId);
    }
    const meshy =
      parseDispatchContract(row.dispatchContract)?.endpointId ===
      MESHY_T25_ENDPOINT;
    if (
      meshy &&
      row.status === "ready" &&
      row.artifactStatus !== "ready" &&
      !isGenerationJobLinked(deps.sqlite, row.id)
    ) {
      const canceled = deps.sqlite
        .transaction(() => {
          const current = readVideoJob(deps.sqlite, row.id);
          return (
            current?.status === "ready" &&
            current.artifactStatus !== "ready" &&
            casTerminalVideoJob(deps.sqlite, {
              jobId: row.id,
              status: "cancelled",
              from: ["ready"],
              retainHold: true,
              now: deps.now(),
              ttlMs,
            })
          );
        })
        .immediate();
      if (canceled) {
        deps.announce(row.id);
        cancelUpstream(row);
        return { outcome: "abandoned" };
      }
    }
    const outcome = cancelRow(row);
    if (
      outcome.outcome === "abandoned" ||
      (meshy && row.status === "cancelled")
    ) {
      cancelUpstream(row);
    }
    return outcome;
  }

  /**
   * fal bills only a job it started. A status read just before the cancel
   * that still says `pending` (fal's IN_QUEUE), followed by a cancel fal
   * accepted, proves it never started, so the slot comes back. Anything
   * else keeps it, as for video: a started job may still finish and bill.
   * fal can start the job between the read and the cancel; that narrow
   * window is accepted. Each call gets the status read's bound, and one that
   * runs out keeps the slot.
   */
  async function cancelQueuedImage(
    row: VideoJobRow,
    upstreamJobId: string
  ): Promise<VideoCancelOutcome> {
    const port = deps.portFor(row.provider, "image");
    if (port.kind !== "remote") {
      return cancelRow(row);
    }
    const before = await readUpstreamStatus(
      port,
      upstreamJobId,
      statusTimeoutMs
    ).catch(() => null);
    const outcome = cancelRow(row);
    if (outcome.outcome !== "abandoned" || port.cancel === undefined) {
      return outcome;
    }
    const cancelled = await port
      .cancel(upstreamJobId, AbortSignal.timeout(statusTimeoutMs))
      .catch((cause: unknown) => {
        logEvent("WARNING", `job upstream cancel failed ${row.id}`, {
          provider: row.provider,
          upstreamJobId,
          error: getErrorMessage(cause),
        });
        return { accepted: false };
      });
    if (
      before?.ok === true &&
      before.status === "pending" &&
      cancelled.accepted
    ) {
      if (releaseCancelledHold(deps.sqlite, row.id)) {
        deps.capacityChanged?.();
      }
    }
    return outcome;
  }

  function cancelRow(row: VideoJobRow): VideoCancelOutcome {
    if (row.status === "queued") {
      if (
        casTerminalVideoJob(deps.sqlite, {
          jobId: row.id,
          status: "cancelled",
          from: ["queued"],
          retainHold: false,
          now: deps.now(),
          ttlMs,
        })
      ) {
        if (row.provider === "kie") {
          tasks.get(row.id)?.controller.abort();
        }
        deps.announce(row.id);
        return { outcome: "cancelled" };
      }
      return cancelRow(readVideoJob(deps.sqlite, row.id) ?? row);
    }
    if (
      row.status === "running" &&
      !isSynchronousJob(row.provider, row.modality)
    ) {
      if (
        casTerminalVideoJob(deps.sqlite, {
          jobId: row.id,
          status: "cancelled",
          from: ["running"],
          retainHold: true,
          now: deps.now(),
          ttlMs,
        })
      ) {
        deps.announce(row.id);
        return { outcome: "abandoned" };
      }
      return { outcome: "already_terminal", status: terminalStatusOf(row.id) };
    }
    if (row.status === "running") {
      tasks.get(row.id)?.controller.abort();
      const won = casUnknownVideoJob(deps.sqlite, {
        jobId: row.id,
        status: "result_unknown",
        from: ["running"],
        clearArtifactOwnership: false,
        now: deps.now(),
        ttlMs,
      });
      if (won) {
        deps.announce(row.id);
        return { outcome: "unknown" };
      }
      return { outcome: "already_terminal", status: terminalStatusOf(row.id) };
    }
    if (
      row.status === "submission_unknown" ||
      row.status === "result_unknown"
    ) {
      return { outcome: "unknown" };
    }
    return { outcome: "already_terminal", status: row.status };
  }

  /** Stop has already committed. Repeating this work can only poll or cancel
   * the previously stored remote identity. The generation scheduler records
   * successful cancellation delivery separately from logical abandonment. */
  async function cancelGeneration(
    jobId: string,
    ownerId: string
  ): Promise<boolean> {
    const row = readVideoJob(deps.sqlite, jobId);
    if (
      !row ||
      row.ownerId !== ownerId ||
      !isGenerationJobLinked(deps.sqlite, jobId)
    ) {
      return false;
    }
    if (row.status !== "running" && row.status !== "cancelled") {
      return true;
    }
    if (isSynchronousJob(row.provider, row.modality)) {
      cancelRow(row);
      return true;
    }
    const upstreamId = row.upstreamJobId;
    if (!upstreamId) {
      // The outstanding submit can still durably supply its one remote ID.
      return false;
    }
    const port = deps.portFor(row.provider, row.modality);
    if (port.kind !== "remote") {
      return false;
    }
    const before =
      row.status === "running"
        ? await readUpstreamStatus(
            port,
            upstreamId,
            statusTimeoutMs,
            row.provider === "kie" && row.modality === "audio"
              ? (row.model ?? undefined)
              : undefined
          ).catch(() => null)
        : null;
    if (before?.ok && before.status === "ready") {
      const saved = deps.sqlite
        .transaction(() => {
          const current = readVideoJob(deps.sqlite, jobId);
          if (
            current?.ownerId !== ownerId ||
            current.upstreamJobId !== upstreamId ||
            current.provider !== row.provider ||
            current.modality !== row.modality ||
            (current.status !== "running" && current.status !== "ready")
          ) {
            return null;
          }
          if (current.status === "running") {
            applyUpstreamStatus(deps.sqlite, {
              jobId,
              upstream: "ready",
              now: deps.now(),
              ttlMs,
            });
          }
          recordJobHostCost(deps.sqlite, jobId, before.cost);
          return { moved: current.status === "running" };
        })
        .immediate();
      if (saved) {
        if (saved.moved) {
          deps.announce(jobId);
        }
        deps.watch(jobId);
      }
      return saved !== null;
    }
    const current = readVideoJob(deps.sqlite, jobId);
    if (current?.ownerId !== ownerId || current.upstreamJobId !== upstreamId) {
      return false;
    }
    const outcome = cancelRow(current);
    if (current.status !== "cancelled" && outcome.outcome !== "abandoned") {
      return true;
    }
    if (!port.cancel) {
      return true;
    }
    const canceled = await port.cancel(
      upstreamId,
      AbortSignal.timeout(statusTimeoutMs),
      parseDispatchContract(row.dispatchContract)?.endpointId
    );
    if (
      canceled.accepted &&
      outcome.outcome === "abandoned" &&
      row.modality === "image" &&
      before?.ok &&
      before.status === "pending" &&
      releaseCancelledHold(deps.sqlite, jobId)
    ) {
      deps.capacityChanged?.();
    }
    return canceled.remote === undefined
      ? canceled.accepted
      : canceled.remote !== "unknown";
  }

  async function observeKnownSubmit(
    jobId: string,
    person: Person
  ): Promise<VideoSubmitServiceOutcome | undefined> {
    const intent = readJobIntent(deps.sqlite, jobId);
    if (intent === null) {
      return undefined;
    }
    return toSubmitOutcome(
      jobId,
      knownClaim(jobId, intent.state),
      modalityOfJobId(jobId) ?? "video",
      person
    );
  }
  return {
    submit,
    dispatchGeneration,
    observeKnownSubmit,
    status,
    result,
    maskCandidates,
    cancel,
    cancelGeneration,
    stopGenerationPreparation: (jobId) => tasks.get(jobId)?.controller.abort(),
    watchGenerationResult: deps.watch,
    shutdown,
  };
}
