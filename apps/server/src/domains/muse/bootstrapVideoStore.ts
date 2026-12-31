import { randomUUID } from "node:crypto";
import { stat, unlink } from "node:fs/promises";
import { join } from "node:path";
import type { JobModality } from "@splayflo/wire";
import { MUSE_MEDIA_DIR } from "@/constants/server";
import { sqlite } from "@/core/db";
import { catalogGrant } from "@/core/llm/contracts/catalogGrant";
import type { ProviderId } from "@/core/llm/provider";
import { getProviderById } from "@/core/llm/provider";
import type { UsageStore } from "@/core/usage/createUsageStore";
import { materializeArtifact } from "@/domains/muse/artifacts/materializeArtifact";
import {
  removeSunoAudioStages,
  sweepSunoAudioStages,
} from "@/domains/muse/artifacts/sunoAudioStage";
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import {
  createEventHub,
  type EventHub,
} from "@/domains/muse/events/createEventHub";
import { createSafeAnnounce } from "@/domains/muse/events/createSafeAnnounce";
import type { createGenerationScheduler } from "@/domains/muse/generation/createGenerationScheduler";
import type { PrepareGenerationResultDeps } from "@/domains/muse/generation/prepareGenerationResult";
import { reconcileGenerationRecovery } from "@/domains/muse/generation/reconcileGenerationRecovery";
import { createFileJobResult } from "@/domains/muse/media/createFileJobResult";
import { hashFile } from "@/domains/muse/media/hashFile";
import type { MediaStore } from "@/domains/muse/media/types";
import {
  createVideoJobService,
  type VideoJobServiceDeps,
} from "@/domains/muse/service/createVideoJobService";
import { persistMaskCandidates } from "@/domains/muse/service/persistMaskCandidates";
import { resolveVideoHost } from "@/domains/muse/service/resolveVideoHost";
import type { VideoJobService } from "@/domains/muse/service/types";
import { acquireVideoStoreOwner } from "@/domains/muse/store/acquireVideoStoreOwner";
import { collectExpiredVideoJobs } from "@/domains/muse/store/collectExpiredVideoJobs";
import {
  CAPACITY_HOLD_MS,
  JOB_USAGE_SWEEP_INTERVAL_MS,
  MAX_CONCURRENT_AUDIO_JOBS,
  MAX_CONCURRENT_IMAGE_JOBS,
  MAX_CONCURRENT_MODEL_JOBS,
  MAX_CONCURRENT_VIDEO_JOBS,
  TERMINAL_ROW_TTL_MS,
  UPSTREAM_STATUS_TIMEOUT_MS,
} from "@/domains/muse/store/constants";
import { listMediaFiles } from "@/domains/muse/store/listMediaFiles";
import { parseAcceptedProvenance } from "@/domains/muse/store/parseAcceptedProvenance";
import { recoverVideoJobs } from "@/domains/muse/store/recoverVideoJobs";
import { releaseVideoStoreOwner } from "@/domains/muse/store/releaseVideoStoreOwner";
import { startJobUpkeep } from "@/domains/muse/store/startJobUpkeep";
import { sweepJobUsage } from "@/domains/muse/store/sweepJobUsage";
import {
  createJobWatcher,
  type JobWatcherDeps,
} from "@/domains/muse/watcher/createJobWatcher";
import { isPidLive } from "@/utils/isPidLive";

export type VideoStoreHandle = {
  service: VideoJobService;
  hub: EventHub;
  generation?: ReturnType<typeof createGenerationScheduler>;
  discardSunoResult: (runId: string) => Promise<void>;
  /**
   * Awaits `beforeRelease` after the event hub closed and the service shut
   * down, and only then releases the owner row: work that still writes the
   * store (the sync cleanup's pass) ends while the row says a server runs.
   */
  shutdown: (beforeRelease: () => Promise<void>) => Promise<void>;
};

/**
 * `usage`: the usage store the job sweep writes into, on the same database.
 * `media`: the media store, prepared here once the owner lock is held.
 * `exit`: `process.exit` by default; a test's throws, so nothing after it runs.
 */
export async function bootstrapVideoStore(deps: {
  usage: UsageStore;
  media: MediaStore;
  collectSunoAudio?: JobWatcherDeps["collectSunoAudio"];
  readSunoTarget?: Parameters<
    typeof collectExpiredVideoJobs
  >[0]["readSunoTarget"];
  /** Builds the authenticated core and repairs authoritative projections before legacy upkeep. */
  prepareGeneration?: (hub: EventHub) => void;
  attachGeneration?: (
    deps: Pick<VideoJobServiceDeps, "bootToken" | "limits" | "holdMs"> & {
      mediaWorker: ReturnType<typeof createVideoJobService>;
      hub: EventHub;
      retainCandidates: NonNullable<
        PrepareGenerationResultDeps["retainCandidates"]
      >;
      announceJob: (runId: string) => void;
    }
  ) => ReturnType<typeof createGenerationScheduler>;
  exit?: (code: number) => never;
}): Promise<VideoStoreHandle> {
  const bootToken = randomUUID();

  const owner = acquireVideoStoreOwner(sqlite, {
    pid: process.pid,
    token: bootToken,
    now: () => Date.now(),
    isPidLive,
  });

  if (!owner.ok) {
    console.error(
      `muse: another process holds the video store owner lock (pid ${owner.pid})`
    );
    (deps.exit ?? process.exit)(1);
  }

  const hub = createEventHub({ sqlite });
  // Migrations ran in bootAccounts. Reconcile while the owner row is held,
  // before starting recovery or constructing the sync core.
  try {
    reconcileGenerationRecovery(sqlite);
    deps.prepareGeneration?.(hub);
  } catch (error) {
    releaseVideoStoreOwner(sqlite, bootToken);
    throw error;
  }

  // Only the lock's holder empties store/tmp/: a second process, refused
  // above, would otherwise delete a live server's uploads in flight.
  await deps.media.prepare();
  await sweepSunoAudioStages(MUSE_MEDIA_DIR, sqlite);
  const portFor = (id: ProviderId, modality: JobModality) => {
    const provider = getProviderById(id);
    if (modality === "image") {
      return provider.imageJobs;
    }
    if (modality === "audio") {
      return (
        provider.audioJobs ?? {
          kind: "synchronous",
          async generate() {
            return {
              ok: false,
              certainty: "rejected",
              error: "This host has no audio operation",
            };
          },
        }
      );
    }
    return modality === "model" ? provider.modelJobs : provider.video;
  };
  const retainCandidates: NonNullable<
    PrepareGenerationResultDeps["retainCandidates"]
  > = async (row, retain, expected, segmentPrimaryHash) => {
    const port = portFor(row.provider, row.modality);
    if (port.kind !== "remote") {
      return {
        ok: false,
        code: "unsupported",
        error: "This host has no mask collection",
      };
    }
    return persistMaskCandidates({
      row,
      port,
      retain,
      expected,
      segmentPrimaryHash,
      media: deps.media,
      dir: MUSE_MEDIA_DIR,
      signal: AbortSignal.timeout(120_000),
    });
  };
  const fileJobResult = createFileJobResult({
    sqlite,
    media: deps.media,
    skipGeneration: deps.attachGeneration !== undefined,
    fileCandidates: async (row) => {
      if (
        parseAcceptedProvenance(row.acceptedProvenance)?.output.decoder.id !==
        "mask-candidates"
      ) {
        return;
      }
      const port = portFor(row.provider, row.modality);
      if (port.kind !== "remote") {
        return;
      }
      const retained = await persistMaskCandidates({
        row,
        port,
        media: deps.media,
        dir: MUSE_MEDIA_DIR,
        signal: AbortSignal.timeout(120_000),
      });
      if (!retained.ok) {
        throw new Error(retained.error);
      }
    },
  });

  const recoveryReport = await recoverVideoJobs({
    sqlite,
    mediaDir: MUSE_MEDIA_DIR,
    bootToken,
    now: () => Date.now(),
    ttlMs: TERMINAL_ROW_TTL_MS,
    listFiles: () => listMediaFiles(MUSE_MEDIA_DIR),
    fileExists: async (path) => {
      try {
        await stat(path);
        return true;
      } catch {
        return false;
      }
    },
    statFile: async (path) => {
      const stats = await stat(path);
      return { size: stats.size };
    },
    removeFile: async (path) => {
      await unlink(path);
    },
    fileJobResult,
    hashFile,
  });

  console.info("muse: video job recovery", recoveryReport);

  const materialize: VideoJobServiceDeps["materialize"] = (args) =>
    materializeArtifact({
      mediaDir: MUSE_MEDIA_DIR,
      jobId: args.jobId,
      token: args.token,
      stream: args.stream,
      mediaType: args.mediaType,
      maxBytes: MAX_GENERATED_MEDIA_BYTES,
      signal: args.signal,
      validate: args.validate,
    });
  const removeFile = async (path: string) => {
    await unlink(path);
  };
  let generation: ReturnType<typeof createGenerationScheduler> | undefined;
  // A ring that fails never fails the job write it follows.
  const ring = createSafeAnnounce(hub.announce);
  const announce = (jobId: string) => {
    ring(jobId);
    generation?.onJobChange(jobId);
  };
  const watcher = createJobWatcher({
    sqlite,
    mediaDir: MUSE_MEDIA_DIR,
    now: () => Date.now(),
    ttlMs: TERMINAL_ROW_TTL_MS,
    statusTimeoutMs: UPSTREAM_STATUS_TIMEOUT_MS,
    portFor,
    materialize,
    removeFile,
    fileJobResult,
    announce,
    collectSunoAudio: deps.collectSunoAudio,
  });
  const limits = {
    video: MAX_CONCURRENT_VIDEO_JOBS,
    image: MAX_CONCURRENT_IMAGE_JOBS,
    model: MAX_CONCURRENT_MODEL_JOBS,
    audio: MAX_CONCURRENT_AUDIO_JOBS,
  };
  const service = createVideoJobService({
    registryFor: async () => (await catalogGrant()).registry,
    sqlite,
    mediaDir: MUSE_MEDIA_DIR,
    media: deps.media,
    bootToken,
    now: () => Date.now(),
    limits,
    holdMs: CAPACITY_HOLD_MS,
    ttlMs: TERMINAL_ROW_TTL_MS,
    resolveHost: resolveVideoHost,
    portFor,
    materialize,
    removeFile,
    fileJobResult,
    announce,
    watch: watcher.track,
    capacityChanged: () => generation?.wake(),
  });

  try {
    generation = deps.attachGeneration?.({
      bootToken,
      limits,
      holdMs: CAPACITY_HOLD_MS,
      mediaWorker: service,
      hub,
      retainCandidates,
      announceJob: ring,
    });
    generation?.start();
  } catch (error) {
    generation?.stop();
    releaseVideoStoreOwner(sqlite, bootToken);
    throw error;
  }

  const discardSunoResult = async (runId: string) => {
    await watcher.discard(runId);
    await removeSunoAudioStages(MUSE_MEDIA_DIR, runId);
  };

  // After recovery, so the first runs see the rows recovery settled. The
  // usage sweep runs before the first cleanup, so no row goes unrecorded.
  const stopUpkeep = startJobUpkeep({
    sweepUsage: () => {
      sweepJobUsage({ sqlite, usage: deps.usage });
    },
    collect: () =>
      collectExpiredVideoJobs({
        sqlite,
        now: () => Date.now(),
        discardSunoResult,
        readSunoTarget: deps.readSunoTarget,
        removeCandidates: (jobId) =>
          unlink(join(MUSE_MEDIA_DIR, "mask-candidates", `${jobId}.json`)),
        removeFile: async (path) => {
          await unlink(path);
        },
      }),
    sweepIntervalMs: JOB_USAGE_SWEEP_INTERVAL_MS,
    cleanupIntervalMs: 24 * 60 * 60 * 1000,
    onError: (task, cause) => {
      console.error(
        task === "cleanup"
          ? "muse: video job GC failed"
          : "muse: job usage sweep failed",
        cause
      );
    },
  });
  // After recovery, which releases a dead process's claims: every watched
  // row is picked up here, and a minute scan catches any it loses later.
  watcher.start();

  let shuttingDown = false;

  const shutdown = async (
    beforeRelease: () => Promise<void>
  ): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    generation?.stop();
    stopUpkeep();
    hub.close();
    watcher.stop();
    try {
      await service.shutdown();
      await watcher.idle();
      await generation?.idle();
    } finally {
      await beforeRelease();
    }
    releaseVideoStoreOwner(sqlite, bootToken);
  };

  return { service, hub, shutdown, generation, discardSunoResult };
}
