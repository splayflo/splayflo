import { isNativePromptSnapshot, NATIVE_PROMPT_LIMITS } from "@splayflo/sync";
import { MUSE_GENERATION_STORE_HEADER } from "@splayflo/wire";
import { Elysia, status, t } from "elysia";
import { requirePerson } from "@/core/auth/requestPerson";
import type { createOwnerPromptRecovery } from "./createOwnerPromptRecovery";

const ROUTE = "/api/muse/agent/owner/canvases/:canvasId";
const field = t.Union([t.Literal("context"), t.Literal("user")]);
const nodeId = t.String({ minLength: 1, maxLength: 512 });
const ordinal = t.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER });

export function createOwnerPromptRecoveryRoutes({
  recovery,
  storeId,
}: {
  recovery: ReturnType<typeof createOwnerPromptRecovery>;
  storeId: string;
}) {
  function personId(request: Request): string {
    const person = requirePerson(request);
    if (person.kind !== "person" || person.development) {
      throw status(404, { code: "unavailable" });
    }
    if (request.headers.get(MUSE_GENERATION_STORE_HEADER) !== storeId) {
      throw status(409, { code: "store_reset" });
    }
    return person.id;
  }
  return new Elysia({ name: "muse-owner-prompt-recovery" })
    .onAfterHandle(({ set }) => {
      set.headers["cache-control"] = "no-store";
    })
    .onError(({ set }) => {
      set.headers["cache-control"] = "no-store";
    })
    .get(
      `${ROUTE}/prompt-changes`,
      ({ request, params, query }) =>
        recovery.read(personId(request), params.canvasId, {
          node: {
            id: query.nodeId,
            incarnation: { client: query.client, clock: query.clock },
          },
          field: query.field,
        }) ?? status(404, { code: "unavailable" }),
      {
        query: t.Object({
          nodeId,
          field,
          client: t.Numeric({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }),
          clock: t.Numeric({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }),
        }),
      }
    )
    .post(
      `${ROUTE}/prompt-recovery`,
      ({ request, params, body }) => {
        const owner = personId(request);
        const { choice, draft, ...target } = body;
        if (choice === "merged") {
          return draft === undefined
            ? recovery.resolve(owner, params.canvasId, { ...target, choice })
            : status(400, { code: "invalid_prompt_recovery" });
        }
        if (!isNativePromptSnapshot(draft)) {
          return status(400, { code: "invalid_prompt_recovery" });
        }
        if (
          Buffer.byteLength(JSON.stringify(draft)) > NATIVE_PROMPT_LIMITS.bytes
        ) {
          return status(413, { code: "size_limit" });
        }
        return recovery.resolve(owner, params.canvasId, {
          ...target,
          choice,
          draft,
        });
      },
      {
        body: t.Object({
          requestId: t.String({ minLength: 1, maxLength: 128 }),
          node: t.Object({
            id: nodeId,
            incarnation: t.Object({ client: ordinal, clock: ordinal }),
          }),
          field,
          sharingRevision: ordinal,
          expectedRevision: t.String({ pattern: "^[A-Za-z0-9_-]{43}$" }),
          choice: t.Union([t.Literal("draft"), t.Literal("merged")]),
          draft: t.Optional(t.Unknown()),
        }),
      }
    );
}
