import {
  MAX_REQUEST_BODY_BYTES,
  PERSON_CHANGED_CODE,
  PERSON_HEADER,
  PUBLIC_PAGES_PATH,
} from "@splayflo/wire";
import { Elysia, status } from "elysia";
import { HTTP_STATUS } from "@/constants/status";
import {
  ME_PATH,
  OFFLINE_SIGN_OUT_HEADER,
  OFFLINE_SIGN_OUT_VERSION,
  SIGN_IN_REQUIRED_ERROR,
} from "./constants";
import { setRequestPerson } from "./requestPerson";
import type { Identify } from "./types";

/** Better Auth's endpoints (sign-in, Google's redirect back, sign-out). It checks Origin itself. */
const AUTH_PATH_PREFIX = "/api/auth/";
const SIGN_OUT_PATH = `${AUTH_PATH_PREFIX}sign-out`;

/** Methods a page on another site cannot use to change anything. */
const SAFE_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * `PUT /api/muse/media/:hash`: the one route whose body may be larger than
 * `MAX_REQUEST_BODY_BYTES`, up to Bun's outer limit (`MAX_STORED_MEDIA_BYTES`).
 */
const MEDIA_UPLOAD_PATH = /^\/api\/muse\/media\/[^/]+$/;

/**
 * A stated body over the largest run request, on any route but the media
 * upload. Bun's outer limit is the media store's 100 MiB, so without this
 * every route, the open ones included, would read up to 100 MiB before
 * refusing. A body sent without `Content-Length` is bounded by Bun alone.
 */
function isTooLarge(request: Request, method: string, path: string): boolean {
  if (method === "PUT" && MEDIA_UPLOAD_PATH.test(path)) {
    return false;
  }
  return Number(request.headers.get("content-length")) > MAX_REQUEST_BODY_BYTES;
}

function isOpen(
  method: string,
  path: string,
  additional?: ReadonlySet<string>
): boolean {
  // OPTIONS: CORS preflights, which the CORS plugin answers. Published pages
  // and their two files are for anyone with the link: reading only.
  return (
    method === "OPTIONS" ||
    path.startsWith(AUTH_PATH_PREFIX) ||
    ((method === "GET" || method === "HEAD") &&
      path.startsWith(PUBLIC_PAGES_PATH)) ||
    (method === "GET" && path === "/api/muse/health") ||
    additional?.has(`${method} ${path}`) === true
  );
}

/**
 * The gate: one `onRequest` hook for the whole app, which Elysia runs for
 * every route whatever the registration order, before the body is read, so a
 * stranger's 15 MB upload is refused unread.
 *
 * Every refusal is thrown, never returned: a value returned from `onRequest`
 * ends the request before `onAfterResponse`, and the request logger would
 * write no line for it. Register it after `cors()`: `onRequest` hooks run in
 * registration order and a throw skips the ones after it, so a gate
 * registered first would send its 401 without CORS headers, and a page on
 * another origin could not read it.
 */
export function createGate(deps: {
  identify: Identify;
  /** Extra public METHOD path pairs supplied only by the embedding server. */
  additionalOpenRoutes?: ReadonlySet<string>;
  trustedOrigins: readonly string[];
  localOrigin?: string;
  enforceOfflineSignOut?: boolean;
  /** Exact mounted routes that check their own OAuth or delegated identity. */
  agentEndpoint?: (method: string, pathname: string) => boolean;
}) {
  const trusted: ReadonlySet<string> = new Set(deps.trustedOrigins);
  const local = deps.localOrigin && new URL(deps.localOrigin);

  return new Elysia()
    .onRequest(async ({ request, set }) => {
      const { method } = request;
      const url = new URL(request.url);
      const path = url.pathname;
      const origin = request.headers.get("origin");
      if (
        local &&
        ((request.headers.get("host") ?? url.host).toLowerCase() !==
          local.host ||
          (origin !== null && origin !== local.origin))
      ) {
        throw status(HTTP_STATUS.FORBIDDEN, { error: "Origin not allowed" });
      }
      const asksWhoIsSignedIn =
        method === "GET" && (path === ME_PATH || path === `${ME_PATH}/`);
      if (asksWhoIsSignedIn) {
        set.headers["cache-control"] = "no-store";
      }
      // First, before the open routes return: they read bodies too.
      if (isTooLarge(request, method, path)) {
        throw status(HTTP_STATUS.PAYLOAD_TOO_LARGE, {
          error: "Request too large",
        });
      }
      // These routes own their challenges and use a separate identity. Never
      // identify a Muse person here, even if a browser sends its cookie.
      if (deps.agentEndpoint?.(method, path)) {
        return;
      }
      const signsOut =
        method === "POST" &&
        (path === SIGN_OUT_PATH || path === `${SIGN_OUT_PATH}/`);
      const usesOfflineSignOut =
        signsOut &&
        request.headers.get(OFFLINE_SIGN_OUT_HEADER) ===
          OFFLINE_SIGN_OUT_VERSION;
      if (deps.enforceOfflineSignOut && signsOut && !usesOfflineSignOut) {
        throw status(HTTP_STATUS.UPGRADE_REQUIRED, {
          error: "Reload Muse before signing out.",
        });
      }
      const expected = request.headers.get(PERSON_HEADER);
      const verifiesSignOutOwner = usesOfflineSignOut && expected !== null;
      if (
        !verifiesSignOutOwner &&
        isOpen(method, path, deps.additionalOpenRoutes)
      ) {
        return;
      }

      const result = await deps.identify(request);
      if (result.kind === "unavailable") {
        // A database error is not a sign-out: Muse retries a 503 and keeps its runs.
        throw status(HTTP_STATUS.SERVICE_UNAVAILABLE, {
          error: "Could not check the session; try again",
        });
      }
      // Better Auth owns the cookies on sign-out. A renewal from the owner
      // check must never compete with its session-clearing cookie.
      if (!verifiesSignOutOwner && result.setCookies.length > 0) {
        set.headers["set-cookie"] = [...result.setCookies];
      }
      if (result.kind === "nobody") {
        throw status(HTTP_STATUS.UNAUTHORIZED, {
          error: SIGN_IN_REQUIRED_ERROR,
        });
      }

      const { person } = result;
      // Check the origin of browser writes even when a sibling host is
      // considered same-site. Scripts may omit the Origin header.
      const originAllowed =
        person.development ||
        SAFE_METHODS.has(method) ||
        origin === null ||
        trusted.has(origin);
      if (!originAllowed) {
        throw status(HTTP_STATUS.FORBIDDEN, { error: "Origin not allowed" });
      }

      // Muse names the person its tab loaded with. A request that slept (a
      // poll's backoff, a resend) may by now carry someone else's cookie.
      // GET /api/me is exempt: it must name whoever is signed in now.
      if (expected !== null && expected !== person.id && !asksWhoIsSignedIn) {
        throw status(HTTP_STATUS.UNAUTHORIZED, { code: PERSON_CHANGED_CODE });
      }

      setRequestPerson(request, person);
      if (
        asksWhoIsSignedIn &&
        deps.enforceOfflineSignOut &&
        person.kind === "person" &&
        !person.development
      ) {
        set.headers[OFFLINE_SIGN_OUT_HEADER] = OFFLINE_SIGN_OUT_VERSION;
      }
    })
    .as("global");
}
