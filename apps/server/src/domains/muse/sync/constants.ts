import { HTTP_STATUS } from "@/constants/status";

/** The sync routes' refusals: each code with its status. */
export const SYNC_ERROR_STATUS = {
  forbidden: HTTP_STATUS.FORBIDDEN,
  world_mismatch: HTTP_STATUS.CONFLICT,
  invalid_request: HTTP_STATUS.BAD_REQUEST,
  invalid_canvas_id: HTTP_STATUS.UNPROCESSABLE_ENTITY,
  invalid_state_vector: HTTP_STATUS.UNPROCESSABLE_ENTITY,
  not_found: HTTP_STATUS.NOT_FOUND,
  deleted: HTTP_STATUS.CONFLICT,
  runs_in_progress: HTTP_STATUS.CONFLICT,
  audience_changed: HTTP_STATUS.CONFLICT,
  not_deleted: HTTP_STATUS.CONFLICT,
} satisfies Record<string, number>;

/** Run cleanup at startup and once a day after that. */
export const SYNC_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

/**
 * How long a shutdown waits for a running cleanup pass to end at its next
 * batch, so it logs its person's line, before the process exits anyway: a
 * pass stuck in a release never holds shutdown up longer.
 */
export const SYNC_CLEANUP_STOP_WAIT_MS = 5000;

/**
 * How far before the latest `savedAt` it has read the cleanup's `refresh()`
 * reads version rows again: re-reading only adds references, and the margin
 * covers a wall clock that steps back between two saves.
 */
export const SYNC_CLEANUP_VERSION_REREAD_MS = 60 * 1000;
