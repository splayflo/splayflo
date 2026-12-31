import {
  CANVAS_REPLACEMENT_MAX_ROWS,
  decodeExchangeRequest,
  SYNC_REQUEST_MAX_BYTES,
} from "@splayflo/sync";
import { MUSE_GENERATION_STORE_HEADER } from "@splayflo/wire";
import { Elysia, status, t } from "elysia";
import { normalizeAgentLabel } from "@/core/auth/agentOAuthConfig";
import { requirePerson } from "@/core/auth/requestPerson";
import type { createAgentAccess } from "./createAgentAccess";
import type { createAgentEdits } from "./createAgentEdits";
import type { createCanvasEnrollment } from "./createCanvasEnrollment";
import type { createCanvasReplacement } from "./createCanvasReplacement";
import { createOwnerPromptRecoveryRoutes } from "./recovery/createOwnerPromptRecoveryRoutes";

const ROOT = "/api/muse/agent/owner";
const CANVAS = `${ROOT}/canvases/:canvasId`;
const CONNECTION = `${ROOT}/connections/:connectionId`;
const REPLACEMENT = `${CANVAS}/replacement/:replacementId`;
const RequestId = t.String({ minLength: 1, maxLength: 128 });
const ChangeId = t.String({ format: "uuid" });
const Revision = t.String({ pattern: "^[A-Za-z0-9_-]{43}$" });
const Incarnation = t.Object({
  client: t.Integer({ minimum: 0 }),
  clock: t.Integer({ minimum: 0 }),
});
const Target = t.Object({
  nodeId: t.String({ minLength: 1, maxLength: 512 }),
  incarnation: Incarnation,
});
const Handoff = t.Intersect([Target, t.Object({ historyRevision: Revision })]);
const Manifest = t.Object({
  graph: Revision,
  listing: Revision,
  histories: t.Record(t.String({ minLength: 1, maxLength: 512 }), Revision),
});

export type AgentOwnerRouteDeps = {
  access: ReturnType<typeof createAgentAccess>;
  edits: ReturnType<typeof createAgentEdits>;
  enroll: ReturnType<typeof createCanvasEnrollment>;
  replacement: ReturnType<typeof createCanvasReplacement>;
  storeId: string;
  origin?: string;
  recovery: Parameters<typeof createOwnerPromptRecoveryRoutes>[0]["recovery"];
};

/** Sharing and Undo require the human gate. Agent bearer identity never reaches it. */
export function createAgentOwnerRoutes(deps?: AgentOwnerRouteDeps) {
  const routes = new Elysia({ name: "muse-agent-owner" });
  if (deps === undefined) {
    return routes;
  }
  const { access, edits, enroll, replacement, storeId } = deps;
  const unavailable = () => status(404, { code: "unavailable" });
  const owner = (request: Request): string => {
    const person = requirePerson(request);
    if (person.kind !== "person" || person.development) {
      throw unavailable();
    }
    if (request.headers.get(MUSE_GENERATION_STORE_HEADER) !== storeId) {
      throw status(409, { code: "store_reset" });
    }
    return person.id;
  };
  const directOwner = (request: Request): string => {
    const personId = owner(request);
    if (requirePerson(request).impersonated === true) {
      throw unavailable();
    }
    return personId;
  };
  const connectionOwner = (request: Request): string => {
    const personId = directOwner(request);
    if (!deps.origin || request.headers.get("origin") !== deps.origin) {
      throw status(403, { code: "origin_not_allowed" });
    }
    return personId;
  };
  return routes
    .use(createOwnerPromptRecoveryRoutes({ recovery: deps.recovery, storeId }))
    .onAfterHandle(({ set }) => {
      set.headers["cache-control"] = "no-store";
    })
    .onError(({ set }) => {
      set.headers["cache-control"] = "no-store";
    })
    .get(`${ROOT}/replacement-capability`, ({ request }) => {
      owner(request);
      return { protocol: 1, recovery: true };
    })
    .get(
      CANVAS,
      ({ params, request }) =>
        access.ownerCanvas(owner(request), params.canvasId) ?? unavailable()
    )
    .post(
      `${CANVAS}/enrollment`,
      ({ params, request, body }) =>
        enroll(owner(request), params.canvasId, body) ?? unavailable(),
      {
        body: t.Object({
          enrollmentId: RequestId,
          manifest: t.Optional(Manifest),
        }),
      }
    )
    .post(
      `${CANVAS}/grants`,
      ({ params, request, body }) =>
        access.changeGrant(directOwner(request), params.canvasId, body) ??
        unavailable(),
      {
        body: t.Object({
          requestId: RequestId,
          connectionId: RequestId,
          expectedRevision: t.Integer({ minimum: 0 }),
          role: t.Union([t.Literal("view"), t.Literal("edit"), t.Null()]),
          selection: t.Optional(t.Array(Handoff, { maxItems: 128 })),
        }),
      }
    )
    .get(
      `${CANVAS}/management/:requestId`,
      ({ params, request }) =>
        access.management(owner(request), params.canvasId, params.requestId) ??
        unavailable()
    )
    .post(
      `${CONNECTION}/rename`,
      ({ params, request, body }) => {
        const personId = connectionOwner(request);
        const label = normalizeAgentLabel(body.label);
        if (label === null) {
          return status(422, { code: "invalid_label" });
        }
        return (
          access.renameConnection(personId, params.connectionId, label) ??
          unavailable()
        );
      },
      { body: t.Object({ label: t.String() }) }
    )
    .post(
      `${CONNECTION}/library`,
      ({ params, request }) =>
        access.enableLibrary(connectionOwner(request), params.connectionId) ??
        unavailable(),
      { body: t.Object({ libraryAccess: t.Literal(true) }) }
    )
    .post(
      `${CONNECTION}/revoke`,
      ({ params, request, body }) =>
        access.revokeConnection(
          directOwner(request),
          params.connectionId,
          body.requestId
        ) ?? unavailable(),
      { body: t.Object({ requestId: RequestId }) }
    )
    .get(
      `${CONNECTION}/management/:requestId`,
      ({ params, request }) =>
        access.connectionManagement(
          owner(request),
          params.connectionId,
          params.requestId
        ) ?? unavailable()
    )
    .get(
      `${CANVAS}/activity`,
      ({ params, query, request }) => {
        const personId = owner(request);
        const { beforeAt, beforeChangeId } = query;
        if ((beforeAt === undefined) !== (beforeChangeId === undefined)) {
          return status(400, { code: "invalid_cursor" });
        }
        const cursor =
          beforeAt === undefined || beforeChangeId === undefined
            ? undefined
            : { at: beforeAt, changeId: beforeChangeId };
        return (
          edits.activity(personId, params.canvasId, cursor) ?? unavailable()
        );
      },
      {
        query: t.Object({
          beforeAt: t.Optional(
            t.Numeric({
              minimum: 0,
              maximum: Number.MAX_SAFE_INTEGER,
              multipleOf: 1,
            })
          ),
          beforeChangeId: t.Optional(ChangeId),
        }),
      }
    )
    .get(
      `${CANVAS}/activity/:changeId`,
      ({ params, request }) =>
        edits.activityById(owner(request), params.canvasId, params.changeId) ??
        unavailable(),
      { params: t.Object({ canvasId: t.String(), changeId: ChangeId }) }
    )
    .post(
      `${CANVAS}/activity/:changeId/undo`,
      ({ params, request, body }) =>
        edits.undo(
          directOwner(request),
          params.canvasId,
          params.changeId,
          body.removing
        ),
      { body: t.Object({ removing: t.Array(Target, { maxItems: 512 }) }) }
    )
    .get(
      REPLACEMENT,
      ({ params, request }) =>
        replacement.status(
          owner(request),
          params.canvasId,
          params.replacementId
        ) ?? unavailable()
    )
    .post(
      `${REPLACEMENT}/begin`,
      ({ params, request, body }) =>
        replacement.begin(
          owner(request),
          params.canvasId,
          params.replacementId,
          body.expectedRows,
          body.baseManifest,
          body.recoveryManifest
        ) ?? unavailable(),
      {
        body: t.Object({
          expectedRows: t.Integer({
            minimum: 1,
            maximum: CANVAS_REPLACEMENT_MAX_ROWS,
          }),
          baseManifest: Manifest,
          recoveryManifest: t.Optional(Manifest),
        }),
      }
    )
    .post(
      `${REPLACEMENT}/stage/:first`,
      async ({ params, request }) => {
        const personId = owner(request);
        if (!/^(0|[1-9][0-9]{0,2})$/u.test(params.first)) {
          return status(400, { code: "invalid_rows" });
        }
        const bytes = new Uint8Array(await request.arrayBuffer());
        if (bytes.length > SYNC_REQUEST_MAX_BYTES) {
          return status(413, { code: "size_limit" });
        }
        let messages: ReturnType<typeof decodeExchangeRequest>;
        try {
          messages = decodeExchangeRequest(bytes);
        } catch {
          return status(400, { code: "invalid_rows" });
        }
        return (
          replacement.stage(
            personId,
            params.canvasId,
            params.replacementId,
            Number(params.first),
            messages
          ) ?? unavailable()
        );
      },
      { parse: "none" }
    )
    .post(
      `${REPLACEMENT}/commit`,
      ({ params, request }) =>
        replacement.commit(
          owner(request),
          params.canvasId,
          params.replacementId
        ) ?? unavailable()
    )
    .post(
      `${REPLACEMENT}/cancel`,
      ({ params, request }) =>
        replacement.cancel(
          owner(request),
          params.canvasId,
          params.replacementId
        ) ?? unavailable()
    );
}
