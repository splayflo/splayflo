import { join } from "node:path";
import { SYNC_SWEEP_MS } from "@splayflo/sync";
import { MUSE_MEDIA_DIR } from "@/constants/server";
import { bootAccounts } from "@/core/auth/bootAccounts";
import { createAgentOAuth } from "@/core/auth/createAgentOAuth";
import { createIdentify } from "@/core/auth/createIdentify";
import { db, sqlite } from "@/core/db";
import { catalogGrant } from "@/core/llm/contracts/catalogGrant";
import { getProviderById } from "@/core/llm/provider";
import { logEvent } from "@/core/logEvent";
import { createUsageStore } from "@/core/usage/createUsageStore";
import {
  type AgentHttp,
  createAgentHttp,
} from "@/domains/muse/agentAccess/createAgentHttp";
import { createAgentOwnerRuntime } from "@/domains/muse/agentAccess/createAgentOwnerRuntime";
import { createAgentTools } from "@/domains/muse/agentAccess/createAgentTools";
import { pruneAgentPrivateData } from "@/domains/muse/agentAccess/pruneAgentPrivateData";
import { bootstrapVideoStore } from "@/domains/muse/bootstrapVideoStore";
import { collectSunoAudio } from "@/domains/muse/generation/collectSunoAudio";
import type { GenerationRouteDeps } from "@/domains/muse/generation/createGenerationRoutes";
import { createGenerationScheduler } from "@/domains/muse/generation/createGenerationScheduler";
import { createGenerationSync } from "@/domains/muse/generation/createGenerationSync";
import { createGenerationTextWorker } from "@/domains/muse/generation/createGenerationTextWorker";
import {
  createTextSnapshot,
  type TextSnapshots,
} from "@/domains/muse/generation/createTextSnapshot";
import { createGenerationOwnerReader } from "@/domains/muse/generation/readGenerationOwner";
import { createMediaStore } from "@/domains/muse/media/createMediaStore";
import { readFreeBytes } from "@/domains/muse/media/readFreeBytes";
import { createPageStore } from "@/domains/muse/pages/createPageStore";
import { resolveVideoHost } from "@/domains/muse/service/resolveVideoHost";
import { SYNC_CLEANUP_INTERVAL_MS } from "@/domains/muse/sync/constants";
import { runSyncCleanup } from "@/domains/muse/sync/runSyncCleanup";
import { scheduleSyncCleanup } from "@/domains/muse/sync/scheduleSyncCleanup";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { readMuseGenerationMode } from "@/utils/readMuseGenerationMode";
import { readMuseWorld } from "@/utils/readMuseWorld";
import { resolveCorsOrigins } from "@/utils/resolveCorsOrigins";
import type { MuseAppDeps } from "./muse";

/** Both entries share accounts, workers, recovery, sync and shutdown. */
export async function bootMuse(
  listen: (deps: MuseAppDeps) => void,
  standalone?: { databasePath: string; origin: string }
) {
  const generationMode =
    standalone && !process.env.MUSE_GENERATION_MODE
      ? "server"
      : readMuseGenerationMode(process.env);
  const sharedCanvas =
    generationMode === "server" && process.env.MUSE_AGENT_ACCESS === "1";
  // Migrations, the production checks, Better Auth and the development user,
  // before the job store takes its owner lock.
  const { auth, allowed, env, allowedOrigins } = await bootAccounts({
    db,
    env: process.env,
    now: () => Date.now(),
    agentOAuth: sharedCanvas || undefined,
    standalone,
  });
  // Already resolved: bootAccounts awaited it.
  const authContext = await auth.$context;
  const usage = createUsageStore(db);
  const mediaStoreDir = join(MUSE_MEDIA_DIR, "store");
  const media = createMediaStore({
    db,
    dir: mediaStoreDir,
    now: () => Date.now(),
    freeBytes: () => readFreeBytes(mediaStoreDir),
  });
  const pages = createPageStore({ db, now: Date.now });
  const generationBoot: {
    runtime?: ReturnType<typeof createGenerationSync>;
    textSnapshots?: TextSnapshots;
  } = {};
  const readOwner = createGenerationOwnerReader(db, allowed, env.devIdentity);
  const registryFor = async () => (await catalogGrant()).registry;
  const videoStore = await bootstrapVideoStore({
    usage,
    media,
    readSunoTarget: (...args) =>
      generationBoot.runtime?.readSunoTarget(...args) ?? "unreadable",
    collectSunoAudio(row, port, signal) {
      const runtime = generationBoot.runtime;
      return runtime
        ? collectSunoAudio(
            { ...runtime, media, mediaDir: MUSE_MEDIA_DIR, now: Date.now },
            row,
            port,
            signal
          )
        : Promise.resolve("done");
    },
    prepareGeneration(hub) {
      const runtime = createGenerationSync({
        db,
        sqlite,
        now: Date.now,
        worldFor: (storeId) => readMuseWorld(process.env, storeId),
        mode: generationMode,
        sharedCanvas,
      });
      runtime.repair(hub.announceSync);
      generationBoot.runtime = runtime;
    },
    attachGeneration(worker) {
      const runtime = generationBoot.runtime;
      if (!runtime) {
        throw new Error("Generation sync preparation did not finish");
      }
      const snapshots = createTextSnapshot(worker.hub.announceGeneration);
      generationBoot.textSnapshots = snapshots;
      return createGenerationScheduler({
        ...worker,
        ...runtime,
        sqlite,
        media,
        readOwner,
        registryFor,
        now: Date.now,
        resolveHost: resolveVideoHost,
        announce: worker.hub.announceSync,
        announceGeneration: worker.hub.announceGeneration,
        text: {
          textWorker: createGenerationTextWorker({ snapshots }),
          textProvider: getProviderById,
          usage,
        },
      });
    },
  });
  const runtime = generationBoot.runtime;
  if (!runtime) {
    throw new Error("Generation sync preparation did not finish");
  }
  const { sync, syncStore, store, project } = runtime;
  const oauth = createAgentOAuth({
    auth,
    db,
    allowed,
    storeId: sync.storeId,
    now: Date.now,
  });
  const editEnabled =
    oauth !== undefined && process.env.MUSE_AGENT_EDIT_ENABLED === "1";
  const agentOwner =
    generationMode === "server"
      ? createAgentOwnerRuntime({
          db,
          sync,
          now: Date.now,
          announce: videoStore.hub.announceSync,
          announceActivity: videoStore.hub.announceAgentActivity,
          setup: oauth?.setup ?? {},
          editEnabled,
        })
      : undefined;
  const generation: GenerationRouteDeps = {
    sqlite,
    sync,
    store,
    project,
    media,
    now: Date.now,
    readOwner,
    registryFor,
    resolveHost: resolveVideoHost,
    announce: videoStore.hub.announceSync,
    announceGeneration: videoStore.hub.announceGeneration,
    textSnapshots: generationBoot.textSnapshots,
    stopText: videoStore.generation?.stopText,
    stopMediaPreparation: videoStore.generation?.stopMediaPreparation,
    watchResult: videoStore.generation?.watchResult,
    discardSunoResult: videoStore.discardSunoResult,
    wake: videoStore.generation?.wake,
  };
  let agentHttp: AgentHttp | undefined;
  if (
    oauth !== undefined &&
    agentOwner !== undefined &&
    env.secret !== undefined
  ) {
    const origin = new URL(oauth.setup.endpoint).origin;
    const tools = createAgentTools({
      db,
      usage,
      generation,
      access: agentOwner.access,
      edits: agentOwner.edits,
      media,
      origin,
      referenceSecret: env.secret,
    });
    agentHttp = createAgentHttp({ oauth, origin, tools, editEnabled });
  }
  // Only the video store lock holder may replace the active setup link.
  auth.localOwner?.start();
  const sweep = setInterval(() => sync.core.sweep(), SYNC_SWEEP_MS);
  // Once now, then daily, over the core the routes use, so its cache stays
  // right; a removal's or a relisting's events reach the person's streams.
  const stopSyncCleanup = scheduleSyncCleanup({
    run: (stopped) => {
      if (!stopped()) {
        pruneAgentPrivateData(db, Date.now());
      }
      return runSyncCleanup({
        db,
        store: syncStore,
        core: sync.core,
        media,
        now: () => Date.now(),
        announce: (event) => videoStore.hub.announceSync(event),
        yieldNow: () => new Promise((resolve) => setImmediate(resolve)),
        stopped,
      });
    },
    intervalMs: SYNC_CLEANUP_INTERVAL_MS,
    onError: (cause) => {
      logEvent("ERROR", "sync cleanup failed", {
        error: getErrorMessage(cause),
      });
    },
  });
  listen({
    service: videoStore.service,
    jobEvents: videoStore.hub,
    auth,
    identify: createIdentify({
      auth,
      allowed,
      devIdentity: env.devIdentity,
      now: () => Date.now(),
    }),
    trustedOrigins: auth.localOwner
      ? [auth.localOwner.env.baseURL]
      : authContext.trustedOrigins,
    enforceOfflineSignOut: process.env.MUSE_OFFLINE_SIGN_OUT === "1",
    usage,
    media,
    corsOrigins: auth.localOwner
      ? []
      : resolveCorsOrigins({
          production: env.production,
          allowedOrigins,
        }),
    sync,
    generation,
    pages,
    agentOwner,
    agentHttp,
  });

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, async () => {
      try {
        // The step runs after the event hub closed and before the owner row
        // is released, so the row holds while a pass still deletes. A
        // running cleanup pass ends at its next batch and logs its person's
        // line first; one that does not end within SYNC_CLEANUP_STOP_WAIT_MS
        // is cut off by the exit that follows the release.
        await videoStore.shutdown(async () => {
          clearInterval(sweep);
          await stopSyncCleanup();
        });
      } finally {
        process.exit(0);
      }
    });
  }
}
