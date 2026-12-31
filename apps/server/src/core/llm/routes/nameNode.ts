import type { ContractRegistry } from "@splayflo/models";
import { MOCK_ONLY_CODE } from "@splayflo/wire";
import { Elysia, t } from "elysia";
import { ROUTES } from "@/constants/routes";
import { LLM_MOCK_HEADER, MOCK_ONLY_MESSAGE } from "@/constants/server";
import { HTTP_STATUS } from "@/constants/status";
import { checkAccess } from "@/core/auth/checkAccess";
import { requirePerson } from "@/core/auth/requestPerson";
import { prepareNameCall } from "@/core/llm/contracts/prepareNameCall";
import { ContractRefSchema } from "@/core/llm/contracts/submissionSchema";
import type { UsageStore } from "@/core/usage/createUsageStore";
import { textUsageRecord } from "@/core/usage/textUsageRecord";
import { writeUsageRecord } from "@/core/usage/writeUsageRecord";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { getErrorStatusCode } from "@/utils/getErrorStatusCode";
import { type MockOnlyResponse, MockOnlyResponseSchema } from "../constants";
import { sanitizeNodeName } from "../nameNode/sanitizeNodeName";
import type { TextResult } from "../types";

const LlmNameBodySchema = t.Object(
  {
    kind: t.String({ minLength: 1 }),
    text: t.Optional(t.String()),
    imageDataUrl: t.Optional(t.String()),
    usedNames: t.Optional(t.Array(t.String())),
    mock: t.Optional(t.Boolean()),
    modelRef: t.Optional(t.String({ minLength: 1 })),
    operationId: t.Optional(t.String({ minLength: 1 })),
    contract: t.Optional(ContractRefSchema),
  },
  { additionalProperties: false }
);

const LlmNameOkResponseSchema = t.Object({ name: t.String() });
const LlmNameErrorResponseSchema = t.Object({ error: t.String() });

/**
 * `POST /api/llm/name`, a paid call. It writes a usage record (kind `name`)
 * where the host's call ends, and still no completion row.
 */
export function createLlmNameRoute(deps: {
  usage: UsageStore;
  standaloneOrigin?: string;
  registry?: ContractRegistry;
}) {
  return new Elysia({ prefix: ROUTES.LLM.PREFIX }).post(
    ROUTES.LLM.NAME,
    async ({
      body,
      set,
      request,
    }): Promise<{ name: string } | { error: string } | MockOnlyResponse> => {
      const person = requirePerson(request);
      // Before the model resolves, so a refused call never reaches a host.
      if (
        !checkAccess(person, { kind: "generate", mock: body.mock === true })
      ) {
        set.status = HTTP_STATUS.FORBIDDEN;
        return { code: MOCK_ONLY_CODE, error: MOCK_ONLY_MESSAGE };
      }
      if (body.text === undefined && body.imageDataUrl === undefined) {
        set.status = HTTP_STATUS.BAD_REQUEST;
        return { error: "Provide either text or imageDataUrl" };
      }

      const prepared = await prepareNameCall({
        body,
        person,
        registry: deps.registry,
      });
      if (!prepared.ok) {
        set.status = prepared.status;
        return prepared.body;
      }
      const { provider, call, modelRef: namingModel } = prepared;
      const startTime = Date.now();
      const recordUsage = (
        status: "ok" | "failed",
        result?: TextResult
      ): void => {
        writeUsageRecord(
          deps.usage,
          textUsageRecord({
            person,
            origin: request.headers.get("origin"),
            standaloneOrigin: deps.standaloneOrigin,
            kind: "name",
            model: namingModel,
            host: provider.id,
            status,
            usage: result?.usage,
            cost: result?.cost,
            startedAt: startTime,
            endedAt: Date.now(),
          })
        );
      };
      try {
        const result = await provider.generateText(call).then(
          (answered) => {
            recordUsage("ok", answered);
            return answered;
          },
          (error: unknown) => {
            recordUsage("failed");
            throw error;
          }
        );
        const name = sanitizeNodeName(result.text);
        if (name === null) {
          set.status = HTTP_STATUS.BAD_GATEWAY;
          return { error: "Model returned no usable name" };
        }
        if (provider.id === "mock") {
          set.headers = Object.assign(set.headers ?? {}, {
            [LLM_MOCK_HEADER]: "1",
          });
        }
        return { name };
      } catch (error: unknown) {
        set.status = getErrorStatusCode(error) ?? HTTP_STATUS.BAD_GATEWAY;
        return { error: getErrorMessage(error) };
      }
    },
    {
      body: LlmNameBodySchema,
      response: {
        [HTTP_STATUS.OK]: LlmNameOkResponseSchema,
        [HTTP_STATUS.BAD_REQUEST]: LlmNameErrorResponseSchema,
        [HTTP_STATUS.FORBIDDEN]: MockOnlyResponseSchema,
        [HTTP_STATUS.BAD_GATEWAY]: LlmNameErrorResponseSchema,
        default: LlmNameErrorResponseSchema,
      },
      detail: { tags: ["LLM"], operationId: "llmName" },
    }
  );
}
