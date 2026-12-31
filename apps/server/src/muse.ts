import { cors } from "@elysiajs/cors";
import { openapi } from "@elysiajs/openapi";
import {
  GENERATION_DIAGNOSTIC_HEADER,
  MAX_REQUEST_BODY_BYTES,
  MAX_STORED_MEDIA_BYTES,
  MUSE_CHAT_TURN_HEADER,
  SUNO_AUDIO_HEADER,
} from "@splayflo/wire";
import { Elysia } from "elysia";
import {
  DATABASE_PATH,
  LLM_MOCK_HEADER,
  OPENAPI_PATH,
  PORT,
} from "@/constants/server";
import { OFFLINE_SIGN_OUT_HEADER } from "@/core/auth/constants";
import type { Auth } from "@/core/auth/createAuth";
import { createGate } from "@/core/auth/createGate";
import { meRoute } from "@/core/auth/routes/me";
import type { Identify } from "@/core/auth/types";
import { createRequestLogger } from "@/core/createRequestLogger";
import {
  createLlmGenerateRoute,
  createLlmModelsRoute,
  createLlmNameRoute,
  createLlmStreamRoute,
} from "@/core/llm";
import type { AdminStreamCompletion } from "@/core/llm/routes/serveLlmStream";
import { logEvent } from "@/core/logEvent";
import type { UsageStore } from "@/core/usage/createUsageStore";
import { createMuseDomain } from "@/domains/muse";
import {
  type AgentHttp,
  createAgentHttpRoutes,
} from "@/domains/muse/agentAccess/createAgentHttp";
import type { AgentOwnerRouteDeps } from "@/domains/muse/agentAccess/createAgentOwnerRoutes";
import type { EventHub } from "@/domains/muse/events/createEventHub";
import type { GenerationRouteDeps } from "@/domains/muse/generation/createGenerationRoutes";
import type { MediaStore } from "@/domains/muse/media/types";
import type { PageStore } from "@/domains/muse/pages/types";
import { serveMuseEditor } from "@/domains/muse/serveMuseEditor";
import type { VideoJobService } from "@/domains/muse/service/types";
import type { SyncDeps } from "@/domains/muse/sync/types";
import { bootMuse } from "./bootMuse";

export type MuseAppDeps = {
  service: VideoJobService;
  /** The open event streams (`GET /api/muse/events`); the job service and the sync routes ring them. */
  jobEvents: EventHub;
  auth: Auth;
  identify: Identify;
  /**
   * Better Auth's trusted origins, resolved (`(await auth.$context).trustedOrigins`).
   * The gate refuses a session-carrying POST from any other Origin.
   */
  trustedOrigins: readonly string[];
  /** Enable only after the last server accepting legacy sign-out has drained. */
  enforceOfflineSignOut?: boolean;
  /** Exact, separately configured Muse UI origin when it uses a nonstandard host or port. */
  museUiOrigin?: string;
  /** Usage records: one per generation, against the person who ran it. */
  usage: UsageStore;
  /** The media store behind `/api/muse/media/*`; boot prepares it. */
  media: MediaStore;
  /**
   * The origins whose pages may read the answers (`resolveCorsOrigins`): in
   * production only those `ALLOWED_ORIGINS` names, never a local one.
   */
  corsOrigins: readonly (string | RegExp)[];
  /** The sync exchange core, and the world and store id the stream's `open` names. */
  sync: SyncDeps;
  generation?: GenerationRouteDeps;
  agentOwner?: AgentOwnerRouteDeps;
  agentHttp?: AgentHttp;
  /** The published pages behind `/api/muse/pages/*` and the open `/api/pages/*`. */
  pages: PageStore;
};

/**
 * Building the app must stay free of side effects. Bootstrapping the video
 * store acquires the store owner lock on the real database, so doing it at
 * import time meant merely importing `createApp` in a test took the lock on
 * the database the dev server is serving — and refused to start (or exited the
 * test process) whenever the two overlapped. Every dependency comes in as an
 * argument so a test can supply an isolated database and media store.
 */
export function createMuseApp(
  deps: MuseAppDeps,
  extensions: {
    additionalOpenRoutes?: ReadonlySet<string>;
    onAdminStreamCompletion?: AdminStreamCompletion;
  } = {}
) {
  const standaloneOrigin = deps.auth.localOwner?.env.baseURL;
  const app = new Elysia({
    // The outer limit: a media upload's 100 MiB. Every other route is held to
    // MAX_REQUEST_BODY_BYTES by the gate, from its Content-Length.
    serve: {
      maxRequestBodySize: Math.max(
        MAX_REQUEST_BODY_BYTES,
        MAX_STORED_MEDIA_BYTES
      ),
    },
    // Elysia's default hands a route whose handler is a fixed value (the
    // OpenAPI page) to Bun as a static response, which Bun serves without
    // running any `onRequest` hook: the gate would never see it. It also runs
    // the hooks once at registration with a made-up request and drops the
    // promise, so the gate's thrown 401 became an unhandled rejection that
    // killed the server at boot. Off: every route goes through the gate.
    nativeStaticResponse: false,
  });
  // First, and once: its hooks reach only the routes registered after it.
  app.use(createRequestLogger());

  // CORS for pages on another origin: local dev UIs, never a local page in
  // production. Before the gate: `onRequest` hooks run in registration order
  // and a throw skips the ones after it, so a 401 thrown first would leave
  // without CORS headers, and a page on another origin could not read it.
  app.use(
    cors({
      origin: [...deps.corsOrigins],
      credentials: true,
      // Retry-After: a capacity refusal's wait, read by the Muse page on
      // another origin (its submit and status requests).
      exposeHeaders: [
        LLM_MOCK_HEADER,
        MUSE_CHAT_TURN_HEADER,
        "Retry-After",
        OFFLINE_SIGN_OUT_HEADER,
        GENERATION_DIAGNOSTIC_HEADER,
        SUNO_AUDIO_HEADER,
      ],
    })
  );

  // Who is asking, for every route: outside the open list a request needs a
  // session, or the development identity (src/core/auth/createGate.ts).
  app.use(
    createGate({
      identify: deps.identify,
      additionalOpenRoutes: extensions.additionalOpenRoutes,
      trustedOrigins: deps.trustedOrigins,
      localOrigin: standaloneOrigin,
      enforceOfflineSignOut: deps.enforceOfflineSignOut,
      agentEndpoint: deps.agentHttp?.matches,
    })
  );

  app.use(
    openapi({
      path: OPENAPI_PATH,
    })
  );

  // Better Auth serves /api/auth/*. Mounted with no path: given one, Elysia
  // strips it before calling the handler, and Better Auth answers 404. The
  // mount registers ALL /*; every route registered here still wins.
  // Keep it path-less as a guard: if a future Elysia lets Bun's router serve a
  // path mount directly, onRequest would be skipped and the gate would never
  // see it.
  app.mount(deps.auth.handler);
  app.use(meRoute);
  if (deps.agentHttp !== undefined) {
    app.use(createAgentHttpRoutes(deps.agentHttp));
  }
  app.use(
    createMuseDomain(
      deps.service,
      deps.jobEvents,
      deps.media,
      deps.sync,
      deps.pages,
      deps.generation,
      deps.agentOwner,
      standaloneOrigin
    )
  );

  // LLM provider routes (server-side provider credentials)
  app.use(createLlmGenerateRoute({ usage: deps.usage, standaloneOrigin }));
  app.use(createLlmNameRoute({ usage: deps.usage, standaloneOrigin }));
  app.use(
    createLlmStreamRoute({
      onAdminStreamCompletion: extensions.onAdminStreamCompletion,
      turns: deps.agentOwner?.edits.turns,
      usage: deps.usage,
      generation: deps.sync.generation,
      standaloneOrigin,
      museUiOrigin:
        deps.museUiOrigin && deps.trustedOrigins.includes(deps.museUiOrigin)
          ? deps.museUiOrigin
          : undefined,
    })
  );
  app.use(
    createLlmModelsRoute(deps.generation ? deps.sync.generation : undefined)
  );

  return app;
}

if (import.meta.main) {
  if (process.env.SPLAYFLO_DEV_IDENTITY === "1") {
    throw new Error("SPLAYFLO_DEV_IDENTITY is unavailable in standalone Muse");
  }
  // Bind first so PORT=0 has an exact trusted origin before auth starts.
  let app: ReturnType<typeof createMuseApp> | undefined;
  let editorHost: string | undefined;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: PORT,
    development: false,
    idleTimeout: 30,
    maxRequestBodySize: Math.max(
      MAX_REQUEST_BODY_BYTES,
      MAX_STORED_MEDIA_BYTES
    ),
    fetch(request) {
      if (!app) {
        return new Response(null, { status: 503 });
      }
      if (request.headers.get("host")?.toLowerCase() === editorHost) {
        const editor = serveMuseEditor(request);
        if (editor) {
          return editor;
        }
      }
      return app.fetch(request);
    },
  });
  const origin = `http://${server.hostname}:${server.port}`;
  try {
    await bootMuse(
      (deps) => {
        editorHost = new URL(deps.auth.localOwner?.env.baseURL ?? origin).host;
        app = createMuseApp(deps).compile();
        app.server = server;
        logEvent("INFO", `Muse listening on ${origin}`);
      },
      { databasePath: DATABASE_PATH, origin }
    );
  } catch (cause) {
    await server.stop(true);
    throw cause;
  }
}
