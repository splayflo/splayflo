import type { Database } from "bun:sqlite";
import { stat } from "node:fs/promises";
import { MESHY_T25_ENDPOINT } from "@splayflo/models/contracts/models/fal/meshyT25";
import type { JobModality } from "@splayflo/wire";
import type { LlmImageJobProvider } from "@/core/llm/imageJobs/types";
import { isSynchronousJob } from "@/core/llm/isSynchronousJob";
import type { ProviderId } from "@/core/llm/provider";
import type { SunoAudioTakes } from "@/core/llm/video/sunoAudioTakes";
import type { LlmVideoProvider } from "@/core/llm/video/types";
import { logEvent } from "@/core/logEvent";
import { meshyArtifactValidator } from "@/domains/muse/artifacts/meshyArtifactValidator";
import { recoverGenerationArtifact } from "@/domains/muse/artifacts/recoverGenerationArtifact";
import { isSunoGenerationOutput } from "@/domains/muse/generation/sunoRunAudio";
import { hashFile } from "@/domains/muse/media/hashFile";
import type { FileJobResult } from "@/domains/muse/media/types";
import { applyUpstreamStatus } from "@/domains/muse/service/applyUpstreamStatus";
import type { VideoJobServiceDeps } from "@/domains/muse/service/createVideoJobService";
import { readUpstreamStatus } from "@/domains/muse/service/readUpstreamStatus";
import {
  isMaterializerActive,
  type RunMaterializationResult,
  runMaterialization,
} from "@/domains/muse/service/runMaterialization";
import {
  KIE_STATUS_UNAVAILABLE,
  OPENROUTER_MATERIALIZATION_ATTEMPTS,
} from "@/domains/muse/store/constants";
import { isParkedKieJob } from "@/domains/muse/store/isParkedKieJob";
import { parseAcceptedProvenance } from "@/domains/muse/store/parseAcceptedProvenance";
import { parseDispatchContract } from "@/domains/muse/store/parseDispatchContract";
import { casBlockExhaustedArtifact } from "@/domains/muse/store/sql/casBlockExhaustedArtifact";
import { casTerminalVideoJob } from "@/domains/muse/store/sql/casTerminalVideoJob";
import { casUnknownVideoJob } from "@/domains/muse/store/sql/casUnknownVideoJob";
import {
  hasSegmentImageRecipe,
  isGenerationJobLinked,
} from "@/domains/muse/store/sql/isGenerationJobLinked";
import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";
import { recordJobHostCost } from "@/domains/muse/store/sql/recordJobHostCost";
import type { VideoJobRow } from "@/domains/muse/store/types";
import { getErrorMessage } from "@/utils/getErrorMessage";
import {
  BOOT_SAVE_CONCURRENCY,
  CLAIM_RECHECK_MS,
  PROVIDER_LOST_ERROR,
  RESULT_TOO_LARGE_ERROR,
  WATCH_BASE_MS,
  WATCH_KIE_LOOKUP_ATTEMPTS,
  WATCH_MAX_MS,
  WATCH_SCAN_MS,
} from "./constants";
import { createSlots } from "./createSlots";
import { listWatchedJobs } from "./listWatchedJobs";
import { watchBackoffMs } from "./watchBackoffMs";
import { watchDelayMs } from "./watchDelayMs";

export type JobWatcher = {
  track(jobId: string): void;
  discard(jobId: string): Promise<void>;
  idle(): Promise<void>;
  start(): void;
  stop(): void;
};

export type JobWatcherDeps = {
  sqlite: Database;
  mediaDir: string;
  now: () => number;
  ttlMs: number;
  statusTimeoutMs: number;
  portFor: (
    provider: ProviderId,
    modality: JobModality
  ) => LlmVideoProvider | LlmImageJobProvider;
  materialize: VideoJobServiceDeps["materialize"];
  removeFile: (path: string) => Promise<void>;
  /** Files each result it saves in the media store, before the save's ring. */
  fileJobResult: FileJobResult;
  announce: (jobId: string) => void;
  collectSunoAudio?: (
    row: VideoJobRow,
    port: SunoAudioTakes | undefined,
    signal: AbortSignal
  ) => Promise<number | "done">;
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
  every?: (ms: number, run: () => void) => () => void;
};

/** Why a save that left the file missing fails its job. */
function savedFailureError(outcome: RunMaterializationResult): string {
  if (outcome.outcome === "failed") {
    return outcome.error;
  }
  return outcome.outcome === "missing" && outcome.reason === "too_large"
    ? RESULT_TOO_LARGE_ERROR
    : PROVIDER_LOST_ERROR;
}

/** What a turn asks for next: wait this long and take another turn, or stop. */
type Next = number | "done";

/**
 * `backlog`: the row was found by the boot read or the scan, so its save waits
 * for a shared slot. It turns off when the watcher itself writes `ready` after
 * the host said `pending` or `running` at least once (`reads` > 0): that job
 * finished while the server runs and is saved at once. A row whose first read
 * is already `ready` may have finished days ago, so it keeps its place.
 */
type RowState = { reads: number; failures: number; backlog: boolean };

function abortableWait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("aborted"));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("aborted"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function isUnsaved(row: VideoJobRow): boolean {
  return (
    row.artifactStatus === "pending" || row.artifactStatus === "materializing"
  );
}

/** A linked Stop probes the exact remote job before deciding whether to cancel. */
function hasGenerationStop(sqlite: Database, row: VideoJobRow): boolean {
  return Boolean(
    row.ownerId &&
      row.upstreamJobId &&
      isGenerationJobLinked(sqlite, row.id) &&
      sqlite
        .query(`
          SELECT 1
            FROM muse_generation_runs AS run
            JOIN muse_generation_batches AS batch
              ON batch.batchId = run.batchId AND batch.personId = run.personId
           WHERE run.runId = ? AND run.personId = ? AND run.kind = ?
             AND run.providerJobId = ?
             AND batch.status = 'accepted' AND batch.stopRequestedAt IS NOT NULL
        `)
        .get(row.id, row.ownerId, row.modality, row.upstreamJobId)
  );
}

/**
 * The only thing that reads a queued host's status after the submit, and the
 * only thing that saves a queued host's file. One loop per watched row; a row
 * found at boot (or by the minute scan) saves through a shared slot so a
 * backlog never delays a job that finishes now.
 *
 * `stop` ends every loop: a save in flight is aborted, and nothing is read
 * after it. The watcher writes and rings nothing after it, except the release
 * of a claim an aborted download held (`runMaterialization` gives its claim
 * back however the attempt ends). A host read in flight cannot be aborted
 * (`readUpstreamStatus` takes no signal; its own 10 s bound ends it), so its
 * answer is dropped.
 */
export function createJobWatcher(deps: JobWatcherDeps): JobWatcher {
  const wait = deps.wait ?? abortableWait;
  const every =
    deps.every ??
    ((ms: number, run: () => void) => {
      const timer = setInterval(run, ms);
      return () => clearInterval(timer);
    });
  const life = new AbortController();
  const held = new Map<
    string,
    { controller: AbortController; done: Promise<void> }
  >();
  const backlogSaves = createSlots(BOOT_SAVE_CONCURRENCY);
  let stopScan: () => void = () => undefined;

  const moved = (
    row: VideoJobRow,
    status: "ready" | "failed" | "cancelled",
    error?: string
  ): void => {
    deps.announce(row.id);
    logEvent("INFO", `job ${status} ${row.id}`, {
      provider: row.provider,
      modality: row.modality,
      ...(error === undefined ? {} : { error }),
    });
  };

  const failRow = (
    row: VideoJobRow,
    from: "running" | "ready",
    error: string
  ): void => {
    const changed = casTerminalVideoJob(deps.sqlite, {
      jobId: row.id,
      status: "failed",
      from: from === "running" ? ["running", "ready"] : ["ready"],
      error,
      artifactStatus: "missing",
      retainHold: false,
      now: deps.now(),
      ttlMs: deps.ttlMs,
    });
    if (changed) {
      moved(row, "failed", error);
    }
  };

  async function readHost(
    row: VideoJobRow,
    state: RowState,
    signal: AbortSignal
  ): Promise<Next> {
    const port = deps.portFor(row.provider, row.modality);
    if (port.kind !== "remote" || row.upstreamJobId === null) {
      return "done";
    }
    const suno =
      row.modality === "audio" &&
      isSunoGenerationOutput(
        parseDispatchContract(row.dispatchContract)?.output
      );
    const upstream = await readUpstreamStatus(
      port,
      row.upstreamJobId,
      deps.statusTimeoutMs,
      suno && row.provider === "kie" ? (row.model ?? undefined) : undefined
    );
    if (signal.aborted) {
      return "done";
    }
    // Stop's own probe may have saved ready evidence while this read was
    // outstanding. Re-read from SQLite before acting on the older reply.
    const current = readVideoJob(deps.sqlite, row.id);
    if (
      current?.status !== row.status ||
      current.upstreamJobId !== row.upstreamJobId
    ) {
      return 0;
    }
    // A status response can lose the remote ID while Stop's newer probe
    // still has a ready result for it. Leave the row claimable by that probe.
    if (
      (upstream.ok
        ? upstream.status === "expired"
        : upstream.code === "missing") &&
      hasGenerationStop(deps.sqlite, current)
    ) {
      return watchDelayMs(row.modality, state.reads, row.provider);
    }
    if (!upstream.ok) {
      if (upstream.code === "missing") {
        failRow(row, "running", PROVIDER_LOST_ERROR);
        return "done";
      }
      state.failures += 1;
      if (
        row.provider === "kie" &&
        state.failures >= WATCH_KIE_LOOKUP_ATTEMPTS &&
        (row.status !== "running" || !hasGenerationStop(deps.sqlite, current))
      ) {
        if (
          row.status === "running" &&
          casUnknownVideoJob(deps.sqlite, {
            jobId: row.id,
            status: "result_unknown",
            from: ["running"],
            clearArtifactOwnership: false,
            error: KIE_STATUS_UNAVAILABLE,
            now: deps.now(),
            ttlMs: deps.ttlMs,
          })
        ) {
          deps.announce(row.id);
        }
        return "done";
      }
      if (state.failures === 1) {
        logEvent("WARNING", `job watch failed ${row.id}`, {
          provider: row.provider,
          ...(suno ? {} : { error: upstream.error }),
        });
      }
      if (upstream.retryAfterMs === undefined) {
        return watchBackoffMs(state.failures - 1);
      }
      // The host's own wait, kept inside the watcher's bounds: `Retry-After:
      // 0` would read the host in a tight loop, and a huge one would park the
      // row, which the minute scan cannot take back while it is held.
      return Math.min(
        Math.max(upstream.retryAfterMs, WATCH_BASE_MS),
        WATCH_MAX_MS
      );
    }
    if (state.failures > 0) {
      logEvent("INFO", `job watch recovered ${row.id}`, {
        provider: row.provider,
      });
      state.failures = 0;
    }
    // OpenRouter reports a video's cost on the read that says it is done.
    recordJobHostCost(deps.sqlite, row.id, upstream.cost);
    if (upstream.status === "pending" || upstream.status === "running") {
      const delay = watchDelayMs(row.modality, state.reads, row.provider);
      state.reads += 1;
      return delay;
    }
    // `applyUpstreamStatus` also matches a row that is already `ready`, so a
    // move is told from a rewrite by the status just before the write.
    const before = readVideoJob(deps.sqlite, row.id)?.status;
    const written = applyUpstreamStatus(deps.sqlite, {
      jobId: row.id,
      upstream: upstream.status,
      ...(row.status === "result_unknown" ? { from: ["result_unknown"] } : {}),
      ...(upstream.error === undefined
        ? {}
        : { error: suno ? "The Suno task failed" : upstream.error }),
      now: deps.now(),
      ttlMs: deps.ttlMs,
    });
    if (written === "ready" && state.reads > 0) {
      state.backlog = false;
    }
    if (written !== null && written !== before) {
      moved(row, written);
    }
    // The next turn re-reads the row: only a row that is still `ready` goes
    // on to the save step (a Stop during the read leaves it `cancelled`).
    return 0;
  }

  async function save(
    row: VideoJobRow,
    state: RowState,
    signal: AbortSignal
  ): Promise<Next> {
    if (row.artifactStatus === "materializing") {
      return CLAIM_RECHECK_MS;
    }
    if (row.materializationAttempts >= OPENROUTER_MATERIALIZATION_ATTEMPTS) {
      if (
        casBlockExhaustedArtifact(deps.sqlite, {
          jobId: row.id,
          maxAttempts: OPENROUTER_MATERIALIZATION_ATTEMPTS,
          now: deps.now(),
        })
      ) {
        deps.announce(row.id);
      }
      return "done";
    }
    const due = row.nextMaterializationAt;
    if (due !== null && due > deps.now()) {
      return due - deps.now();
    }
    const port = deps.portFor(row.provider, row.modality);
    if (port.kind !== "remote" || row.upstreamJobId === null) {
      return "done";
    }
    const upstreamJobId = row.upstreamJobId;
    const release = state.backlog
      ? await backlogSaves.take(signal)
      : () => undefined;
    try {
      // Read again right before the attempt: the count handed to
      // runMaterialization must be the current one, and a backlog row may
      // have waited a while for its slot.
      const fresh = readVideoJob(deps.sqlite, row.id);
      if (
        signal.aborted ||
        fresh === null ||
        fresh.status !== "ready" ||
        fresh.artifactStatus !== "pending" ||
        (fresh.nextMaterializationAt !== null &&
          fresh.nextMaterializationAt > deps.now())
      ) {
        return 0;
      }
      // A contract job's result is decoded with the output it was dispatched
      // with (fal's depth estimation reads its `image` field only through it).
      const dispatch = parseDispatchContract(fresh.dispatchContract);
      const output = dispatch?.output;
      // A model decoder picks its file list by the run's own settings.
      const accepted = parseAcceptedProvenance(fresh.acceptedProvenance);
      const settings =
        accepted === null || accepted === undefined
          ? undefined
          : Object.fromEntries(
              accepted.settings.map((setting) => [setting.key, setting.value])
            );
      const policy =
        output?.decoder.id === "mask-candidates" &&
        hasSegmentImageRecipe(deps.sqlite, row.id)
          ? "segment-image"
          : undefined;
      let outcome: RunMaterializationResult;
      try {
        outcome = await runMaterialization({
          sqlite: deps.sqlite,
          mediaDir: deps.mediaDir,
          jobId: row.id,
          provider: row.provider,
          modality: row.modality,
          maxAttempts: OPENROUTER_MATERIALIZATION_ATTEMPTS,
          attemptsSoFar: fresh.materializationAttempts,
          now: deps.now,
          ttlMs: deps.ttlMs,
          validate: meshyArtifactValidator(fresh),
          openSource: async (attempt) => {
            if (
              row.provider === "kie" &&
              (output?.datatype !== row.modality ||
                output.decoder.id !==
                  (row.modality === "video" ? "video-url" : "kie-image-url") ||
                output.decoder.version !== 1)
            ) {
              return {
                ok: false,
                code: "failed",
                error: `Kie ${row.modality} job has no readable saved result decoder`,
              };
            }
            return await port.result(
              upstreamJobId,
              AbortSignal.any([attempt, signal]),
              output,
              settings,
              dispatch?.endpointId,
              policy
            );
          },
          materialize: (args) =>
            deps.materialize({
              jobId: row.id,
              ...args,
              signal: AbortSignal.any([args.signal, signal]),
            }),
          removeFile: deps.removeFile,
          fileJobResult: deps.fileJobResult,
        });
      } finally {
        // Every attempt's end rings, one that throws too: it has released
        // its claim (to `pending`, or `blocked` once the attempts are used
        // up), and a tab told `saving: true` reads only after a ring.
        if (!signal.aborted) {
          deps.announce(row.id);
        }
      }
      if (signal.aborted) {
        return "done";
      }
      // An attempt that answered ends a streak of thrown ones, so the next
      // throw is logged again.
      state.failures = 0;
      const after = readVideoJob(deps.sqlite, row.id);
      if (
        after !== null &&
        after.status === "ready" &&
        after.artifactStatus === "missing"
      ) {
        failRow(
          after,
          "ready",
          dispatch?.endpointId === MESHY_T25_ENDPOINT &&
            outcome.outcome === "missing" &&
            outcome.reason === "gone"
            ? "model3d_expired_result"
            : savedFailureError(outcome)
        );
        return "done";
      }
      return 0;
    } finally {
      release();
    }
  }

  async function turn(
    jobId: string,
    state: RowState,
    signal: AbortSignal
  ): Promise<Next> {
    const row = readVideoJob(deps.sqlite, jobId);
    if (row === null) {
      return "done";
    }
    const { materializerToken } = row;
    const synchronous = isSynchronousJob(row.provider, row.modality);
    if (
      row.artifactStatus === "materializing" &&
      materializerToken !== null &&
      (synchronous
        ? row.status === "running" || row.status === "result_unknown"
        : row.status === "ready") &&
      isGenerationJobLinked(deps.sqlite, row.id)
    ) {
      if (isMaterializerActive(materializerToken)) {
        return CLAIM_RECHECK_MS;
      }
      const recovered = await recoverGenerationArtifact(
        {
          ...deps,
          statFile: stat,
          hashFile,
          signal,
        },
        row
      );
      if (recovered === "published") {
        if (!signal.aborted) {
          deps.announce(row.id);
        }
        return "done";
      }
      return recovered === "absent" ? CLAIM_RECHECK_MS : 0;
    }
    if (synchronous) {
      return "done";
    }
    if (row.status === "running" || (!state.backlog && isParkedKieJob(row))) {
      return await readHost(row, state, signal);
    }
    if (row.status === "ready" && isUnsaved(row)) {
      if (
        row.modality === "audio" &&
        isSunoGenerationOutput(
          parseDispatchContract(row.dispatchContract)?.output
        )
      ) {
        const release = await backlogSaves.take(signal);
        try {
          const port = deps.portFor(row.provider, "audio");
          const next = await deps.collectSunoAudio?.(
            row,
            port.kind === "remote" ? port.audioTakes : undefined,
            signal
          );
          if (next === "done" && !signal.aborted) {
            deps.announce(row.id);
          }
          return next ?? "done";
        } catch {
          if (signal.aborted) {
            return "done";
          }
          state.failures += 1;
          if (state.failures === 1) {
            logEvent("WARNING", `Suno audio collection interrupted ${row.id}`);
          }
          return watchBackoffMs(state.failures - 1);
        } finally {
          release();
        }
      }
      return await save(row, state, signal);
    }
    return "done";
  }

  async function watchRow(
    jobId: string,
    backlog: boolean,
    signal: AbortSignal
  ): Promise<void> {
    const state: RowState = { reads: 0, failures: 0, backlog };
    while (!signal.aborted) {
      let next: Next;
      try {
        next = await turn(jobId, state, signal);
      } catch (cause) {
        // A save or a slot wait cut short by `stop` is not a failure.
        if (signal.aborted) {
          return;
        }
        state.failures += 1;
        if (state.failures === 1) {
          logEvent("WARNING", `job watch failed ${jobId}`, {
            error: getErrorMessage(cause),
          });
        }
        next = watchBackoffMs(state.failures - 1);
      }
      if (next === "done" || signal.aborted) {
        return;
      }
      try {
        await wait(next, signal);
      } catch {
        return;
      }
    }
  }

  function follow(jobId: string, backlog: boolean): void {
    if (life.signal.aborted || held.has(jobId)) {
      return;
    }
    const controller = new AbortController();
    const done = watchRow(
      jobId,
      backlog,
      AbortSignal.any([controller.signal, life.signal])
    )
      .catch(() => undefined)
      .finally(() => {
        held.delete(jobId);
      });
    held.set(jobId, { controller, done });
  }

  // A scan that cannot read the database (SQLITE_BUSY, an I/O error) is
  // logged and skipped; the next one tries again. A throw would escape the
  // interval's callback, which ends the process, or stop `start` before it
  // sets up the minute scan.
  const scan = (): void => {
    try {
      for (const { id } of listWatchedJobs(deps.sqlite)) {
        follow(id, true);
      }
    } catch (cause) {
      logEvent("WARNING", "job watch scan failed", {
        error: getErrorMessage(cause),
      });
    }
  };

  return {
    track: (jobId) => follow(jobId, false),
    async discard(jobId) {
      const current = held.get(jobId);
      current?.controller.abort();
      await current?.done;
    },
    async idle() {
      await Promise.all([...held.values()].map(({ done }) => done));
    },
    start() {
      scan();
      stopScan = every(WATCH_SCAN_MS, scan);
    },
    stop() {
      life.abort();
      stopScan();
    },
  };
}
