/** Routes shared by the standalone server and its tools. */
export const ROUTES = {
  LLM: {
    PREFIX: "/api/llm",
    MODELS: "/models",
    NAME: "/name",
  },
  MUSE: {
    HEALTH: "/api/muse/health",
    JOBS: "/api/muse/jobs",
    JOB: "/api/muse/jobs/:jobKey",
    JOB_RESULT: "/api/muse/jobs/:jobKey/result",
    JOB_CANDIDATES: "/api/muse/jobs/:jobKey/candidates",
    EVENTS: "/api/muse/events",
    MEDIA_MISSING: "/api/muse/media/missing",
    MEDIA_FILE: "/api/muse/media/:hash",
    SYNC: "/api/muse/sync",
    SYNC_CHANGES: "/api/muse/sync/changes",
    SYNC_VERSIONS: "/api/muse/sync/versions",
    SYNC_VERSIONS_DELETED: "/api/muse/sync/versions/deleted",
    SYNC_VERSIONS_RECONNECT: "/api/muse/sync/versions/reconnect",
    SYNC_VERSIONS_RESTORE: "/api/muse/sync/versions/restore",
    SYNC_VERSIONS_RESTORE_AS_NEW: "/api/muse/sync/versions/restore-as-new",
    PAGE: "/api/muse/pages/:id",
  },
  /** A published page and its two files: open, outside `/api/muse`. */
  PAGES: {
    PAGE: "/api/pages/:id",
    PAGE_MEDIA: "/api/pages/:id/media/:hash",
  },
} as const;
