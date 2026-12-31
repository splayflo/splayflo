import { unwrapSchema } from "@elysiajs/openapi/openapi";
import type { ContractRegistry } from "@splayflo/models";
import type { GenerationCapability } from "@splayflo/wire";
import { Elysia, t } from "elysia";
import { ROUTES } from "@/constants/routes";
import { HTTP_STATUS } from "@/constants/status";
import { requirePerson } from "@/core/auth/requestPerson";
import { appFromOrigin } from "@/core/usage/appFromOrigin";
import type { UsageStore } from "@/core/usage/createUsageStore";
import type { ChatTurnStore } from "@/domains/muse/agentAccess/createChatTurnStore";
import { requiresMuseMutationUpgrade } from "@/domains/muse/generation/requiresMuseMutationUpgrade";
import {
  LlmBodySchema,
  LlmDefaultResponseSchema,
  MockOnlyResponseSchema,
} from "../constants";
import { type AdminStreamCompletion, serveLlmStream } from "./serveLlmStream";

/**
 * `POST /api/llm/stream`. Each call ends once, as `ok`, `failed` or
 * `cancelled` (the client left first), and that ending writes one usage
 * record and one completion row. A cancelled stream is still read to the
 * host's end, so its record carries the tokens and cost the host billed.
 */
export function createLlmStreamRoute(deps: {
  turns?: ChatTurnStore;
  onAdminStreamCompletion?: AdminStreamCompletion;
  usage: UsageStore;
  registry?: ContractRegistry;
  generation?: GenerationCapability;
  museUiOrigin?: string;
  standaloneOrigin?: string;
}) {
  return new Elysia({ prefix: ROUTES.LLM.PREFIX })
    .get(
      "/chat-turn",
      ({ request, query, set }) => {
        const person = requirePerson(request);
        set.headers["cache-control"] = "no-store";
        const turn =
          deps.turns?.running(person.id, query.canvasId, query.nodeId) ??
          deps.turns?.latest(
            person.id,
            query.canvasId,
            query.nodeId,
            query.messageId
          );
        return {
          turn: turn
            ? {
                turnId: turn.turnId,
                messageId: turn.messageId,
                state:
                  turn.state === "legacy_complete" ? "complete" : turn.state,
              }
            : null,
        };
      },
      {
        query: t.Object({
          messageId: t.Optional(t.String({ minLength: 1, maxLength: 512 })),
          canvasId: t.String({ minLength: 1, maxLength: 512 }),
          nodeId: t.String({ minLength: 1, maxLength: 512 }),
        }),
      }
    )
    .post(
      "/stream",
      async ({ request }) => {
        const person = requirePerson(request);
        const origin = request.headers.get("origin");
        const identifiedApp =
          origin === null
            ? appFromOrigin(new URL(request.url).origin)
            : appFromOrigin(origin, deps.standaloneOrigin);
        const app =
          identifiedApp === "other" && origin === deps.museUiOrigin
            ? "muse"
            : identifiedApp;
        if (
          app === "muse" &&
          requiresMuseMutationUpgrade(deps.generation, request)
        ) {
          return Response.json(
            { code: "client_upgrade_required" },
            { status: 426 }
          );
        }
        return serveLlmStream(
          request,
          person,
          app,
          deps.usage,
          deps.registry,
          undefined,
          {
            turns:
              app === "muse" && !person.development ? deps.turns : undefined,
            onAdminStreamCompletion: deps.onAdminStreamCompletion,
          }
        );
      },
      {
        parse: "none",
        response: {
          [HTTP_STATUS.OK]: t.Any(),
          [HTTP_STATUS.FORBIDDEN]: MockOnlyResponseSchema,
          default: LlmDefaultResponseSchema,
        },
        detail: {
          tags: ["LLM"],
          operationId: "llmStream",
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: unwrapSchema(LlmBodySchema),
                encoding: { fields: { contentType: "application/json" } },
              },
            },
          },
        },
      }
    );
}
