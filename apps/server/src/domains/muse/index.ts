import { Elysia } from "elysia";
import {
  type AgentOwnerRouteDeps,
  createAgentOwnerRoutes,
} from "./agentAccess/createAgentOwnerRoutes";
import type { EventHub } from "./events/createEventHub";
import {
  createGenerationRoutes,
  type GenerationRouteDeps,
} from "./generation/createGenerationRoutes";
import { createMediaRoutes } from "./media/createMediaRoutes";
import type { MediaStore } from "./media/types";
import { createPageRoutes } from "./pages/createPageRoutes";
import type { PageStore } from "./pages/types";
import { museHealthRoute } from "./routes/health";
import { createJobEventsRoute } from "./routes/jobEvents";
import { createVideoJobsRoute } from "./routes/videoJobs";
import type { VideoJobService } from "./service/types";
import { createSyncRoutes } from "./sync/createSyncRoutes";
import type { SyncDeps } from "./sync/types";

export function createMuseDomain(
  service: VideoJobService,
  hub: EventHub,
  media: MediaStore,
  sync: SyncDeps,
  pages: PageStore,
  generation?: GenerationRouteDeps,
  agentOwner?: AgentOwnerRouteDeps,
  standaloneOrigin?: string
) {
  return new Elysia({ name: "domain-muse" })
    .use(museHealthRoute)
    .use(
      createVideoJobsRoute({
        service,
        standaloneOrigin,
        generation: sync.generation,
        linkedForOwner: (personId, runId) =>
          generation?.store.mediaOwner(sync.world, runId)?.personId ===
          personId,
      })
    )
    .use(createJobEventsRoute({ hub, open: sync }))
    .use(createMediaRoutes({ media, world: sync.world }))
    .use(
      createSyncRoutes({
        sync,
        hub,
        wakeGeneration: generation?.wake,
        onChatHistory: agentOwner?.edits.turns.awaitingDelivery,
      })
    )
    .use(createAgentOwnerRoutes(agentOwner))
    .use(createGenerationRoutes(generation && { ...generation, sync }))
    .use(createPageRoutes({ pages, media }));
}
