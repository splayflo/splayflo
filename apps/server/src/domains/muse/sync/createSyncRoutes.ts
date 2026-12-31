import {
  bytesToBase64,
  DEVICE_HEADER,
  decodeExchangeRequest,
  decodeStateVector,
  deletedVersionsReply,
  type ExchangeMessage,
  encodeExchangeReply,
  isCanvasId,
  normalizeDeviceLabel,
  OFFLINE_HEADER,
  type OfflineMark,
  parseDocId,
  parseSyncMessage,
  RECONNECT_HEADER,
  readSharedCanvasOrigins,
  SHARED_CANVAS_ORIGIN_HEADER,
  SYNC_CHANGES_PAGE,
  SYNC_RECONNECT_ID_PATTERN,
  SYNC_RECONNECT_IDS_MAX,
  type SyncEvent,
  versionsReply,
  WORLD_HEADER,
} from "@splayflo/sync";
import { MUSE_GENERATION_STORE_HEADER } from "@splayflo/wire";
import { Elysia, t } from "elysia";
import { ROUTES } from "@/constants/routes";
import { checkAccess } from "@/core/auth/checkAccess";
import { requirePerson } from "@/core/auth/requestPerson";
import type { Person } from "@/core/auth/types";
import { logEvent } from "@/core/logEvent";
import type { EventHub } from "@/domains/muse/events/createEventHub";
import { requiresMuseMutationUpgrade } from "@/domains/muse/generation/requiresMuseMutationUpgrade";
import { SYNC_ERROR_STATUS } from "./constants";
import type { SyncDeps } from "./types";

const ChangesBodySchema = t.Object({
  since: t.Integer({ minimum: 0 }),
  storeId: t.Union([t.String(), t.Null()]),
});
const ChangesReplySchema = t.Object({
  world: t.String(),
  storeId: t.String(),
  headSeq: t.Integer(),
  reset: t.Boolean(),
  docs: t.Array(
    t.Object({
      docId: t.String(),
      lastSeq: t.Integer(),
      status: t.Union([
        t.Literal("live"),
        t.Literal("deleted"),
        t.Literal("removed"),
      ]),
    })
  ),
  more: t.Boolean(),
});
const RefusalSchema = t.Object({ code: t.String() });
// Elysia 1.4.28 strips a field the response schema does not declare: the
// world mismatch's `world` must be named here.
const ConflictSchema = t.Object({
  code: t.String(),
  world: t.Optional(t.String()),
});

const ReasonSchema = t.Union([
  t.Literal("reconnect"),
  t.Literal("deletion"),
  t.Literal("restore"),
]);
const SideSchema = t.Union([t.Literal("before"), t.Literal("copy")]);
const CardsSchema = t.Union([
  t.Object({ cards: t.Union([t.Integer(), t.Null()]) }),
  t.Null(),
]);
const VersionsReplySchema = t.Object({
  versions: t.Array(
    t.Object({
      versionId: t.String(),
      reason: ReasonSchema,
      device: t.String(),
      createdAt: t.Integer(),
      before: CardsSchema,
      copy: CardsSchema,
      restored: t.Union([
        t.Object({
          side: SideSchema,
          reason: ReasonSchema,
          device: t.String(),
        }),
        t.Null(),
      ]),
    })
  ),
});
const DeletedReplySchema = t.Object({
  canvases: t.Array(
    t.Object({
      canvasId: t.String(),
      name: t.Union([t.String(), t.Null()]),
      createdAt: t.Integer(),
      versions: t.Array(
        t.Object({
          deletedBy: t.Union([
            t.Literal("device"),
            t.Literal("elsewhere"),
            t.Null(),
          ]),
          device: t.String(),
          createdAt: t.Integer(),
        })
      ),
    })
  ),
});
const CanvasReconnectsSchema = t.Array(
  t.Object({ canvasId: t.String(), reconnectIds: t.Array(t.String()) })
);
const ReconnectReplySchema = t.Object({
  canvases: CanvasReconnectsSchema,
  deleted: CanvasReconnectsSchema,
});
const RestoreBodySchema = t.Object({
  canvasId: t.String(),
  versionId: t.String(),
  side: SideSchema,
  device: t.String(),
  stateVector: t.String(),
  audienceRevision: t.Optional(t.Integer({ minimum: 0 })),
});
const RestoreReplySchema = t.Object({
  restoredAt: t.Union([t.Integer(), t.Null()]),
  canvasUpdate: t.Union([t.String(), t.Null()]),
});
const RestoreAsNewReplySchema = t.Object({
  canvasId: t.String(),
  name: t.String(),
});
const VersionRefusals = {
  403: RefusalSchema,
  404: RefusalSchema,
  409: ConflictSchema,
  422: RefusalSchema,
  426: RefusalSchema,
};

type Refusal = { status: number; body: { code: string; world?: string } };

/**
 * The sync routes (spec §4), behind the gate. None takes a person id:
 * every document is filed under the session's person. Every answer is
 * `Cache-Control: no-store`.
 *
 * - `POST /api/muse/sync/changes`, JSON `{ since, storeId }`: the documents
 *   changed after `since`, up to `SYNC_CHANGES_PAGE`, with the world.
 * - `POST /api/muse/sync`, the binary exchange: the world header first (409
 *   and nothing touched on a mismatch), then the offline mark (versions spec
 *   §4: `X-Splayflo-Offline: 1` with a reconnect id that is not a UUID is 400
 *   before the body is read), then the whole body read and checked (400 and
 *   nothing applied when malformed), then one transaction. Its events go to
 *   the person's streams only after it committed.
 * - The version routes (versions spec §4), JSON: `/versions`,
 *   `/versions/deleted`, `/versions/reconnect`, `/versions/restore` and
 *   `/versions/restore-as-new`. Each refuses 403, then 409 on another world,
 *   then 422 for a canvas id no document can have, before the core is called.
 */
export function createSyncRoutes(deps: {
  sync: SyncDeps;
  hub: EventHub;
  wakeGeneration?: () => void;
  onChatHistory?: (personId: string, canvasId: string, nodeId: string) => void;
}) {
  /** The asking person, or the refusal every version route answers first; `canvasId` is the body's, when it has one. */
  const admit = (
    request: Request,
    canvasId?: string,
    mutates = false
  ): { person: Person } | Refusal => {
    const person = requirePerson(request);
    if (!checkAccess(person, { kind: "sync" })) {
      return {
        status: SYNC_ERROR_STATUS.forbidden,
        body: { code: "forbidden" },
      };
    }
    if (request.headers.get(WORLD_HEADER) !== deps.sync.world) {
      return {
        status: SYNC_ERROR_STATUS.world_mismatch,
        body: { code: "world_mismatch", world: deps.sync.world },
      };
    }
    if (mutates && requiresMuseMutationUpgrade(deps.sync.generation, request)) {
      return { status: 426, body: { code: "client_upgrade_required" } };
    }
    if (mutates && !storeMatches(request)) {
      return { status: 409, body: { code: "store_reset" } };
    }
    if (canvasId !== undefined && !isCanvasId(canvasId)) {
      return {
        status: SYNC_ERROR_STATUS.invalid_canvas_id,
        body: { code: "invalid_canvas_id" },
      };
    }
    return { person };
  };
  const announce = (events: readonly SyncEvent[]) => {
    for (const event of events) {
      deps.hub.announceSync(event);
    }
  };
  const storeMatches = (request: Request) => {
    const addressed = request.headers.get(MUSE_GENERATION_STORE_HEADER);
    return (
      (deps.sync.generation?.mode !== "server" &&
        deps.sync.generation?.minimumMutationProtocol === undefined) ||
      addressed === deps.sync.storeId
    );
  };
  const logVersions = (
    personId: string,
    canvasId: string | null,
    versions: number,
    startedAt: number
  ) =>
    logEvent("INFO", "sync versions", {
      personId,
      canvasId,
      versions,
      durationMs: Math.round(performance.now() - startedAt),
    });

  return (
    new Elysia({ name: "muse-sync" })
      // Local hooks: they reach only the routes below. The error hook
      // covers Elysia's own validation answer and a thrown error's 500.
      .onAfterHandle(({ set }) => {
        set.headers["cache-control"] = "no-store";
      })
      .onError(({ set }) => {
        set.headers["cache-control"] = "no-store";
      })
      .post(
        ROUTES.MUSE.SYNC_CHANGES,
        ({ body, request, set }) => {
          const person = requirePerson(request);
          if (!checkAccess(person, { kind: "sync" })) {
            set.status = SYNC_ERROR_STATUS.forbidden;
            return { code: "forbidden" };
          }
          const startedAt = performance.now();
          const changes = deps.sync.core.changes(
            person.id,
            body.since,
            body.storeId,
            SYNC_CHANGES_PAGE
          );
          logEvent("INFO", "sync changes", {
            personId: person.id,
            since: body.since,
            docs: changes.docs.length,
            reset: changes.reset,
            durationMs: Math.round(performance.now() - startedAt),
          });
          return { world: deps.sync.world, ...changes };
        },
        {
          body: ChangesBodySchema,
          response: { 200: ChangesReplySchema, 403: RefusalSchema },
          detail: { operationId: "museSyncChanges" },
        }
      )
      .post(
        ROUTES.MUSE.SYNC,
        async ({ request, server, set }) => {
          const person = requirePerson(request);
          // A move of tens of MB is one request. Bun ends a request still
          // unanswered after Elysia's idleTimeout (30 s), however fast its body
          // arrives; this one has no server deadline, as the media upload.
          server?.timeout(request, 0);
          if (!checkAccess(person, { kind: "sync" })) {
            set.status = SYNC_ERROR_STATUS.forbidden;
            return { code: "forbidden" };
          }
          if (request.headers.get(WORLD_HEADER) !== deps.sync.world) {
            set.status = SYNC_ERROR_STATUS.world_mismatch;
            return { code: "world_mismatch", world: deps.sync.world };
          }
          let offline: OfflineMark | undefined;
          if (request.headers.get(OFFLINE_HEADER) === "1") {
            const reconnectId = request.headers.get(RECONNECT_HEADER) ?? "";
            if (!SYNC_RECONNECT_ID_PATTERN.test(reconnectId)) {
              set.status = SYNC_ERROR_STATUS.invalid_request;
              return { code: "invalid_request" };
            }
            offline = {
              reconnectId,
              device: normalizeDeviceLabel(request.headers.get(DEVICE_HEADER)),
            };
          }
          let messages: ExchangeMessage[];
          try {
            messages = decodeExchangeRequest(
              new Uint8Array(await request.arrayBuffer())
            );
            if (
              !readSharedCanvasOrigins(
                messages,
                request.headers.get(SHARED_CANVAS_ORIGIN_HEADER)
              )
            ) {
              throw new Error("Invalid canvas write provenance");
            }
          } catch {
            set.status = SYNC_ERROR_STATUS.invalid_request;
            return { code: "invalid_request" };
          }
          const startedAt = performance.now();
          const mutations = messages.filter(
            ({ message }) => parseSyncMessage(message).type === "update"
          );
          if (
            (mutations.length > 0 || offline !== undefined) &&
            requiresMuseMutationUpgrade(deps.sync.generation, request)
          ) {
            set.status = 426;
            return { code: "client_upgrade_required" };
          }
          if (mutations.length > 0 && !storeMatches(request)) {
            set.status = 409;
            return { code: "store_reset" };
          }
          const result = deps.sync.core.exchange(person.id, messages, offline);
          for (const event of result.events) {
            const parsed = parseDocId(event.docId);
            if (parsed?.kind === "chat") {
              deps.onChatHistory?.(person.id, parsed.canvasId, parsed.nodeId);
            }
            deps.hub.announceSync(event);
          }
          if (deps.sync.handoffLegacy !== undefined) {
            const canvases = new Set<string>();
            for (const { docId } of mutations) {
              const parsed = parseDocId(docId);
              if (parsed && parsed.kind !== "list") {
                canvases.add(parsed.canvasId);
              }
            }
            for (const canvasId of canvases) {
              const events = deps.sync.handoffLegacy(person.id, canvasId);
              announce(events);
              if (events.length > 0) {
                deps.wakeGeneration?.();
              }
            }
          }
          for (const refusal of result.refused) {
            logEvent("WARNING", `sync refused ${refusal.docId}`, {
              personId: person.id,
              reason: refusal.reason,
            });
          }
          for (const event of result.events) {
            if (event.type === "deleted") {
              logEvent("INFO", `sync deleted ${event.docId}`, {
                personId: person.id,
              });
            }
          }
          logEvent("INFO", "sync exchange", {
            personId: person.id,
            messages: messages.length,
            stored: result.stored,
            pending: result.pending,
            refused: result.refused.length,
            durationMs: Math.round(performance.now() - startedAt),
          });
          return new Response(encodeExchangeReply(result.replies), {
            headers: {
              "content-type": "application/octet-stream",
              "cache-control": "no-store",
            },
          });
        },
        {
          // The body is lib0 framing, read whole and checked before anything is applied.
          parse: "none",
          detail: { operationId: "museSyncExchange" },
        }
      )
      .post(
        ROUTES.MUSE.SYNC_VERSIONS,
        ({ body, request, set }) => {
          const admitted = admit(request, body.canvasId);
          if (!("person" in admitted)) {
            set.status = admitted.status;
            return admitted.body;
          }
          const startedAt = performance.now();
          const reply = versionsReply(
            deps.sync.core.versions(admitted.person.id, body.canvasId)
          );
          logVersions(
            admitted.person.id,
            body.canvasId,
            reply.versions.length,
            startedAt
          );
          return reply;
        },
        {
          body: t.Object({ canvasId: t.String() }),
          response: { 200: VersionsReplySchema, ...VersionRefusals },
          detail: { operationId: "museSyncVersions" },
        }
      )
      .post(
        ROUTES.MUSE.SYNC_VERSIONS_DELETED,
        ({ request, set }) => {
          const admitted = admit(request);
          if (!("person" in admitted)) {
            set.status = admitted.status;
            return admitted.body;
          }
          const startedAt = performance.now();
          const reply = deletedVersionsReply(
            deps.sync.core.deletedVersions(admitted.person.id)
          );
          logVersions(
            admitted.person.id,
            null,
            reply.canvases.length,
            startedAt
          );
          return reply;
        },
        {
          // Exactly `{}`: Elysia 1.4.28 validates nothing against an empty
          // t.Object, so an array or a string would pass it.
          body: t.Record(t.String(), t.Never()),
          response: { 200: DeletedReplySchema, ...VersionRefusals },
          detail: { operationId: "museSyncVersionsDeleted" },
        }
      )
      .post(
        ROUTES.MUSE.SYNC_VERSIONS_RECONNECT,
        ({ body, request, set }) => {
          const admitted = admit(request);
          if (!("person" in admitted)) {
            set.status = admitted.status;
            return admitted.body;
          }
          const startedAt = performance.now();
          const found = deps.sync.core.reconnectVersions(
            admitted.person.id,
            body.reconnectIds
          );
          logVersions(
            admitted.person.id,
            null,
            found.canvases.length + found.deleted.length,
            startedAt
          );
          return found;
        },
        {
          body: t.Object({
            reconnectIds: t.Array(t.String(), {
              maxItems: SYNC_RECONNECT_IDS_MAX,
            }),
          }),
          response: { 200: ReconnectReplySchema, ...VersionRefusals },
          detail: { operationId: "museSyncVersionsReconnect" },
        }
      )
      .post(
        ROUTES.MUSE.SYNC_VERSIONS_RESTORE,
        ({ body, request, set }) => {
          const admitted = admit(request, body.canvasId, true);
          if (!("person" in admitted)) {
            set.status = admitted.status;
            return admitted.body;
          }
          // Checked here, not in the core: a vector that reached it malformed
          // would throw after its writes (settled item 13).
          const stateVector = decodeStateVector(body.stateVector);
          if (stateVector === null) {
            set.status = SYNC_ERROR_STATUS.invalid_state_vector;
            return { code: "invalid_state_vector" };
          }
          const startedAt = performance.now();
          const outcome = deps.sync.core.restore(admitted.person.id, {
            canvasId: body.canvasId,
            versionId: body.versionId,
            side: body.side,
            device: normalizeDeviceLabel(body.device),
            stateVector,
            audienceRevision: body.audienceRevision,
          });
          if (outcome.kind === "refused") {
            set.status = SYNC_ERROR_STATUS[outcome.code];
            return { code: outcome.code };
          }
          announce(outcome.events);
          logEvent("INFO", "sync restore", {
            personId: admitted.person.id,
            canvasId: body.canvasId,
            versionId: body.versionId,
            side: body.side,
            newCanvasId: null,
            durationMs: Math.round(performance.now() - startedAt),
          });
          return {
            restoredAt: outcome.restoredAt,
            canvasUpdate:
              outcome.canvasUpdate === null
                ? null
                : bytesToBase64(outcome.canvasUpdate),
          };
        },
        {
          body: RestoreBodySchema,
          response: { 200: RestoreReplySchema, ...VersionRefusals },
          detail: { operationId: "museSyncVersionsRestore" },
        }
      )
      .post(
        ROUTES.MUSE.SYNC_VERSIONS_RESTORE_AS_NEW,
        ({ body, request, set }) => {
          const admitted = admit(request, body.canvasId, true);
          if (!("person" in admitted)) {
            set.status = admitted.status;
            return admitted.body;
          }
          const startedAt = performance.now();
          const outcome = deps.sync.core.restoreAsNew(admitted.person.id, {
            canvasId: body.canvasId,
          });
          if (outcome.kind === "refused") {
            set.status = SYNC_ERROR_STATUS[outcome.code];
            return { code: outcome.code };
          }
          announce(outcome.events);
          logEvent("INFO", "sync restore", {
            personId: admitted.person.id,
            canvasId: body.canvasId,
            versionId: null,
            side: null,
            newCanvasId: outcome.canvasId,
            durationMs: Math.round(performance.now() - startedAt),
          });
          return { canvasId: outcome.canvasId, name: outcome.name };
        },
        {
          body: t.Object({ canvasId: t.String() }),
          response: { 200: RestoreAsNewReplySchema, ...VersionRefusals },
          detail: { operationId: "museSyncVersionsRestoreAsNew" },
        }
      )
  );
}
