import { isRecord, type SyncRemote, SyncRemoteError } from "@splayflo/flow";
import {
  DEVICE_HEADER,
  decodeExchangeRequest,
  OFFLINE_HEADER,
  parseSyncMessage,
  RECONNECT_HEADER,
  SHARED_CANVAS_ORIGIN_HEADER,
  WORLD_HEADER,
} from "@splayflo/sync";
import {
  GENERATION_BRIDGE_PROTOCOL,
  MUSE_GENERATION_STORE_HEADER,
  MUSE_PROTOCOL_HEADER,
} from "@splayflo/wire";
import { API_BASE } from "@/components/Flow/apiBase";
import { fetchJsonWithDeadline } from "@/components/Flow/media/fetchJsonWithDeadline";
import type { MuseEventStream } from "@/events/types";
import {
  bindAuthRequest,
  type RequestAuthentication,
} from "@/session/bindAuthRequest";
import { personHeaders } from "@/session/personHeaders";
import type { FetchFn } from "@/session/types";
import {
  SYNC_CHANGES_PATH,
  SYNC_DEADLINES,
  SYNC_EXCHANGE_PATH,
  SYNC_VERSIONS_DELETED_PATH,
  SYNC_VERSIONS_PATH,
  SYNC_VERSIONS_RECONNECT_PATH,
  SYNC_VERSIONS_RESTORE_AS_NEW_PATH,
  SYNC_VERSIONS_RESTORE_PATH,
} from "./constants";
import { createMuseSharedReplacement } from "./createMuseSharedReplacement";
import { isReconnectVersions } from "./isReconnectVersions";
import { isRestoreAsNewReply } from "./isRestoreAsNewReply";
import { isRestoreReply } from "./isRestoreReply";
import { isSyncChangesAnswer } from "./isSyncChangesAnswer";
import { readDeletedVersionsReply } from "./readDeletedVersionsReply";
import { readVersionsReply } from "./readVersionsReply";
import { sendSyncExchange } from "./sendSyncExchange";

/** A refusal's JSON body, or undefined when its bytes are not JSON. */
function readJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return;
  }
}

/**
 * The error a sync request rejects with for an answer that is not its reply
 * (sync spec §12, versions spec §7): a 401 says nobody is signed in
 * (`person_changed` included), a 409 whose body names no code or
 * `world_mismatch` that this copy's world is not the server's (carrying the
 * body's `world`, or null when the body names none; the server before
 * versions answered every 409 so), any other 409 code a `conflict`, a 404
 * `not-found`, a 400 that the request was malformed; anything else, Elysia's
 * 422 for a malformed body and a 413 included, is `failed`. Each carries the
 * HTTP `status` and the body's `code` when it is a string.
 */
function rejection(
  status: number,
  payload: unknown,
  request: string
): SyncRemoteError {
  const message = `${request}: HTTP ${status}`;
  const code =
    isRecord(payload) && typeof payload.code === "string" ? payload.code : null;
  const details = { status, code };
  if (status === 401) {
    return new SyncRemoteError("signed-out", message, null, details);
  }
  if (status === 409) {
    if (code !== null && code !== "world_mismatch") {
      return new SyncRemoteError("conflict", message, null, details);
    }
    const world =
      isRecord(payload) &&
      typeof payload.world === "string" &&
      payload.world !== ""
        ? payload.world
        : null;
    return new SyncRemoteError("world-mismatch", message, world, details);
  }
  if (status === 404) {
    return new SyncRemoteError("not-found", message, null, details);
  }
  if (status === 400) {
    return new SyncRemoteError("invalid", message, null, details);
  }
  return new SyncRemoteError("failed", message, null, details);
}

/** `read` for a reply whose shape a type guard checks and which needs no change. */
function accepting<Answer>(
  isAnswer: (payload: unknown) => payload is Answer
): (payload: unknown) => Answer | null {
  return (payload) => (isAnswer(payload) ? payload : null);
}

/**
 * Muse's sync remote (sync spec §8, §12; versions spec §7): the sync routes
 * on this page's own server (`API_BASE`), each with the person header and
 * its deadline (`SYNC_DEADLINES`), and the tab's one event stream for
 * `listen`. Each request passes its signal on, so an abort settles it at
 * once. A request that gets no reply, or a 200 whose body is not the
 * route's reply, rejects `failed`; a 401 revokes the originating attempt.
 * The sync client stops at a `signed-out` until the stream's
 * next `open`. A marked exchange carries the three offline headers; the five
 * version routes post JSON under the world header.
 *
 * It reads `events` only inside `listen`, never while it is built: the
 * remote is built while `museStorage` loads, inside the import cycle
 * museStorage → sync remote → stream → session → museStorage.
 */
export function createMuseSyncRemote(deps: {
  /** The tab's event stream, `() => museEventStream`, read only inside `listen`. */
  events: () => Pick<MuseEventStream, "listen">;
  /** Who is signed in in this tab: `museSession.tabPersonId()`, read at each request. */
  personId: () => string | null;
  authentication?: () => RequestAuthentication;
  mutationProtocol?: (world: string | null) => number;
  syncAuthority?: (world: string | null) => Promise<{
    protocol: number;
    storeId: string | null;
    writable: boolean;
  }>;
  onUpgradeRequired?: (
    personId: string | null,
    world: string | null,
    protocol: number,
    storeId: string | null
  ) => void;
  onListen?: () => () => void;
  fetchFn?: FetchFn;
  createXhr?: () => XMLHttpRequest;
}): SyncRemote {
  // Looked up per call, so a test's spy on the global fetch is seen.
  const fetchFn: FetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init));
  const createXhr = deps.createXhr ?? (() => new XMLHttpRequest());
  const authentication = (personId: string | null, signal: AbortSignal) => {
    const bound = bindAuthRequest(deps.authentication?.(), signal, personId);
    if (bound === null) {
      throw new SyncRemoteError(
        "signed-out",
        "Sync authentication is unavailable"
      );
    }
    return bound;
  };
  const mutationHeaders = (
    world: string | null,
    writes: boolean,
    authority:
      | { protocol: number; storeId: string | null; writable: boolean }
      | undefined
  ): Record<string, string> => {
    if (authority?.writable === false && writes) {
      throw rejection(
        426,
        { code: "client_upgrade_required" },
        "Sync mutation"
      );
    }
    return {
      [MUSE_PROTOCOL_HEADER]: String(
        authority?.protocol ??
          deps.mutationProtocol?.(world) ??
          GENERATION_BRIDGE_PROTOCOL
      ),
      ...(authority?.storeId
        ? { [MUSE_GENERATION_STORE_HEADER]: authority.storeId }
        : {}),
    };
  };
  const reportUpgrade = (
    status: number,
    personId: string | null,
    world: string | null,
    headers: Record<string, string>
  ) => {
    if (status === 426) {
      deps.onUpgradeRequired?.(
        personId,
        world,
        Number(headers[MUSE_PROTOCOL_HEADER]),
        headers[MUSE_GENERATION_STORE_HEADER] ?? null
      );
    }
  };

  /**
   * POSTs `body` as JSON and answers what `read` makes of the 200 reply's
   * body (null: it is not the route's reply). Any other answer rejects as
   * `rejection` does; no reply, or a 200 `read` refuses, rejects `failed`
   * (`shape` only names what was expected, in its message). `world` is sent
   * under the world header when the route needs it.
   */
  const postJson = async <Answer>(request: {
    name: string;
    path: string;
    body: unknown;
    world: string | null;
    deadlineMs: number;
    signal: AbortSignal;
    read: (payload: unknown) => Answer | null;
    shape: string;
    mutation?: boolean;
  }): Promise<Answer> => {
    const personId = deps.personId();
    const auth = authentication(personId, request.signal);
    const protocolHeaders = request.mutation
      ? mutationHeaders(
          request.world,
          true,
          deps.syncAuthority === undefined
            ? undefined
            : await deps.syncAuthority(request.world)
        )
      : {};
    if (auth.signal.aborted) {
      throw new SyncRemoteError("failed", `${request.name}: Stopped`);
    }
    const reply = await fetchJsonWithDeadline({
      fetchFn,
      url: `${API_BASE}${request.path}`,
      init: {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(request.world === null ? {} : { [WORLD_HEADER]: request.world }),
          ...personHeaders(personId),
          ...protocolHeaders,
        },
        body: JSON.stringify(request.body),
      },
      deadlineMs: request.deadlineMs,
      signal: auth.signal,
      unauthorizedAtHeaders: deps.authentication !== undefined,
    });
    if (!reply.ok) {
      throw new SyncRemoteError("failed", `${request.name}: ${reply.error}`);
    }
    if (reply.status !== 200) {
      auth.observe(reply.status);
      reportUpgrade(reply.status, personId, request.world, protocolHeaders);
      throw rejection(reply.status, reply.payload, request.name);
    }
    const answer = request.read(reply.payload);
    if (answer === null) {
      throw new SyncRemoteError(
        "failed",
        `${request.name}: the answer is not ${request.shape}`
      );
    }
    return answer;
  };

  return {
    replaceSharedCanvas: createMuseSharedReplacement({
      base: API_BASE,
      fetchFn,
      personId: deps.personId,
      authenticate: authentication,
    }),
    changes: (since, storeId, signal) =>
      postJson({
        name: "Sync changes",
        path: SYNC_CHANGES_PATH,
        body: { since, storeId },
        world: null,
        deadlineMs: SYNC_DEADLINES.changesMs,
        signal,
        read: accepting(isSyncChangesAnswer),
        shape: "a listing page",
      }),

    exchange: async (world, body, signal, offline, sharedOrigins) => {
      const personId = deps.personId();
      const auth = authentication(personId, signal);
      const protocolHeaders = mutationHeaders(
        world,
        deps.syncAuthority !== undefined &&
          (offline !== undefined ||
            decodeExchangeRequest(body).some(
              ({ message }) => parseSyncMessage(message).type === "update"
            )),
        deps.syncAuthority === undefined
          ? undefined
          : await deps.syncAuthority(world)
      );
      if (auth.signal.aborted) {
        throw new SyncRemoteError("failed", "Sync exchange: Stopped");
      }
      const reply = await sendSyncExchange({
        createXhr,
        url: `${API_BASE}${SYNC_EXCHANGE_PATH}`,
        body,
        headers: {
          [WORLD_HEADER]: world,
          ...(offline === undefined
            ? {}
            : {
                [OFFLINE_HEADER]: "1",
                [RECONNECT_HEADER]: offline.reconnectId,
                [DEVICE_HEADER]: offline.device,
              }),
          ...personHeaders(personId),
          ...protocolHeaders,
          ...(sharedOrigins === undefined
            ? {}
            : { [SHARED_CANVAS_ORIGIN_HEADER]: sharedOrigins }),
        },
        signal: auth.signal,
        unauthorizedAtHeaders: deps.authentication !== undefined,
      });
      if (!reply.ok) {
        throw new SyncRemoteError("failed", `Sync exchange: ${reply.error}`);
      }
      if (reply.status !== 200) {
        auth.observe(reply.status);
        reportUpgrade(reply.status, personId, world, protocolHeaders);
        throw rejection(reply.status, readJson(reply.bytes), "Sync exchange");
      }
      return reply.bytes;
    },

    versions: (world, body, signal) =>
      postJson({
        name: "Sync versions",
        path: SYNC_VERSIONS_PATH,
        body,
        world,
        deadlineMs: SYNC_DEADLINES.versionsMs,
        signal,
        read: readVersionsReply,
        shape: "a list of versions",
      }),
    deletedVersions: (world, body, signal) =>
      postJson({
        name: "Sync deleted versions",
        path: SYNC_VERSIONS_DELETED_PATH,
        body,
        world,
        deadlineMs: SYNC_DEADLINES.versionsMs,
        signal,
        read: readDeletedVersionsReply,
        shape: "a list of deleted canvases",
      }),
    reconnectVersions: (world, body, signal) =>
      postJson({
        name: "Sync reconnect versions",
        path: SYNC_VERSIONS_RECONNECT_PATH,
        body,
        world,
        deadlineMs: SYNC_DEADLINES.versionsMs,
        signal,
        read: accepting(isReconnectVersions),
        shape: "a list of reconnect versions",
      }),
    restoreVersion: (world, body, signal) =>
      postJson({
        name: "Sync restore",
        path: SYNC_VERSIONS_RESTORE_PATH,
        body,
        world,
        deadlineMs: SYNC_DEADLINES.versionsMs,
        signal,
        read: accepting(isRestoreReply),
        mutation: true,
        shape: "a restore",
      }),
    restoreAsNew: (world, body, signal) =>
      postJson({
        name: "Sync restore as new",
        path: SYNC_VERSIONS_RESTORE_AS_NEW_PATH,
        body,
        world,
        deadlineMs: SYNC_DEADLINES.versionsMs,
        signal,
        read: accepting(isRestoreAsNewReply),
        mutation: true,
        shape: "a restored canvas",
      }),

    listen: (listener) => {
      const stopSync = deps.events().listen(listener);
      // Install generation after sync so this open resets catch-up before negotiation.
      const stopGeneration = deps.onListen?.();
      return () => {
        stopGeneration?.();
        stopSync();
      };
    },
  };
}
