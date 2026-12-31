import { unwrapSchema } from "@elysiajs/openapi/openapi";
import type { ContractRegistry } from "@splayflo/models";
import { Elysia } from "elysia";
import { ROUTES } from "@/constants/routes";
import { LLM_MOCK_HEADER } from "@/constants/server";
import { HTTP_STATUS } from "@/constants/status";
import { requirePerson } from "@/core/auth/requestPerson";
import { logCompletion } from "@/core/db/utils";
import { prepareTextCall } from "@/core/llm/contracts/prepareTextCall";
import { serverLogger } from "@/core/logger";
import type { UsageStore } from "@/core/usage/createUsageStore";
import { textUsageRecord } from "@/core/usage/textUsageRecord";
import { writeUsageRecord } from "@/core/usage/writeUsageRecord";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { getErrorStatusCode } from "@/utils/getErrorStatusCode";
import {
  LlmBodySchema,
  LlmDefaultResponseSchema,
  LlmGenerateOkResponseSchema,
  type LlmGenerateResponse,
  type MockOnlyResponse,
  MockOnlyResponseSchema,
} from "../constants";
import { describeMessagesForLog } from "../describeMessagesForLog";
import type { TextResult } from "../types";

/**
 * `POST /api/llm/generate`. One usage record is written where the host's
 * call ends, `ok` or `failed`; a request refused before that writes none.
 */
export function createLlmGenerateRoute(deps: {
  usage: UsageStore;
  standaloneOrigin?: string;
  registry?: ContractRegistry;
}) {
  return new Elysia({ prefix: ROUTES.LLM.PREFIX }).post(
    "/generate",
    async ({
      set,
      request,
    }): Promise<LlmGenerateResponse | MockOnlyResponse> => {
      const person = requirePerson(request);
      const prepared = await prepareTextCall(request, person, deps.registry);
      if (!prepared.ok) {
        set.status = prepared.status;
        return prepared.body;
      }
      const { provider, call: common, modelRef } = prepared;
      const body = { model: modelRef, prompt: common.prompt };
      const messages = common.messages;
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
            kind: "text",
            model: body.model,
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
        serverLogger.info(request, `Generating text for model: ${body.model}`);

        // Recorded where the host's call ends, so nothing after it can
        // write a second record.
        const result = await provider.generateText(common).then(
          (answered) => {
            recordUsage("ok", answered);
            return answered;
          },
          (error: unknown) => {
            recordUsage("failed");
            throw error;
          }
        );

        serverLogger.info(
          request,
          `Generation finished for model ${body.model}. Tokens: ${result.usage?.totalTokens ?? "unknown"}`
        );

        logCompletion(
          {
            provider: provider.id,
            model: body.model,
            prompt:
              body.prompt ??
              (messages
                ? describeMessagesForLog(messages)
                : "No prompt provided"),
            systemPrompt:
              typeof common.system === "string" ? common.system : null,
            response: result.text,
            tokensPrompt: result.usage?.inputTokens,
            tokensCompletion: result.usage?.outputTokens,
            tokensTotal: result.usage?.totalTokens,
            latencyMs: Date.now() - startTime,
          },
          person
        );

        if (provider.id === "mock") {
          set.headers = Object.assign(set.headers ?? {}, {
            [LLM_MOCK_HEADER]: "1",
          });
        }

        return {
          text: result.text,
          finishReason: result.finishReason,
          usage: result.usage,
          providerMetadata: result.providerMetadata,
          response: result.response,
        };
      } catch (error: unknown) {
        const message = getErrorMessage(error);
        serverLogger.error(
          request,
          `Generation error for model ${body.model}`,
          {
            error: message,
          }
        );
        logCompletion(
          {
            provider: provider.id,
            model: body.model,
            prompt: body.prompt ?? "No prompt provided",
            response: "",
            status: "error",
            error: message,
            latencyMs: Date.now() - startTime,
          },
          person
        );
        set.status = getErrorStatusCode(error) ?? HTTP_STATUS.BAD_GATEWAY;
        return { error: message };
      }
    },
    {
      parse: "none",
      response: {
        [HTTP_STATUS.OK]: LlmGenerateOkResponseSchema,
        [HTTP_STATUS.FORBIDDEN]: MockOnlyResponseSchema,
        default: LlmDefaultResponseSchema,
      },
      detail: {
        tags: ["LLM"],
        operationId: "llmGenerate",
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
