import { Elysia, StatusMap } from "elysia";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { logEvent } from "./logEvent";

/**
 * Elysia's own refusals of a request (no route, a body that fails its schema,
 * an unparsable body). The request line already reports their status; they
 * carry no thrown message worth an ERROR line.
 */
const REFUSAL_CODES: ReadonlySet<string> = new Set([
  "NOT_FOUND",
  "VALIDATION",
  "PARSE",
  "INVALID_COOKIE_SIGNATURE",
  "INVALID_FILE_TYPE",
]);

/** Exclude internal service requests from the application log. */
const UNLOGGED_PATH_PREFIX = "/internal/";

function levelFor(status: number): "INFO" | "WARNING" | "ERROR" {
  if (status >= 500) {
    return "ERROR";
  }
  if (status >= 400) {
    return "WARNING";
  }
  return "INFO";
}

/** A returned `Response` carries its own status; otherwise `set` holds it. */
function statusOf(
  set: { status?: number | keyof StatusMap },
  responseValue: unknown
): number {
  if (responseValue instanceof Response) {
    return responseValue.status;
  }
  if (set.status === undefined) {
    return 200;
  }
  return typeof set.status === "number" ? set.status : StatusMap[set.status];
}

/**
 * One line per request, written once the response has been handed over, with
 * that request's own duration: each start time is keyed by its own Request.
 * Registered once, first, with `.as("global")` so its hooks reach every route
 * added after it. CORS preflights and paths under `/internal/` are not logged.
 *
 * A streamed body is logged when its headers are handed to Bun, not when its
 * last byte leaves; a route that streams logs its own end line.
 */
export function createRequestLogger(
  now: () => number = () => performance.now()
) {
  const startedAt = new WeakMap<Request, number>();
  const elapsedMs = (request: Request): number | undefined => {
    const start = startedAt.get(request);
    return start === undefined ? undefined : Math.round(now() - start);
  };

  return new Elysia()
    .onRequest(({ request }) => {
      // A request without a start time writes no line and no ERROR line.
      if (
        request.method !== "OPTIONS" &&
        !new URL(request.url).pathname.startsWith(UNLOGGED_PATH_PREFIX)
      ) {
        startedAt.set(request, now());
      }
    })
    .onError(({ request, path, code, error }) => {
      if (typeof code === "number" || REFUSAL_CODES.has(code)) {
        return;
      }
      const durationMs = elapsedMs(request);
      if (durationMs === undefined) {
        return;
      }
      logEvent(
        "ERROR",
        `${request.method} ${path} threw: ${getErrorMessage(error)}`,
        { durationMs }
      );
    })
    .onAfterResponse(({ request, path, set, responseValue }) => {
      const durationMs = elapsedMs(request);
      if (durationMs === undefined) {
        return;
      }
      const status = statusOf(set, responseValue);
      logEvent(levelFor(status), `${request.method} ${path} ${status}`, {
        durationMs,
      });
    })
    .as("global");
}
