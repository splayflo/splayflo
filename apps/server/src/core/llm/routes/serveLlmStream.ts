import type { ContractRegistry } from "@splayflo/models";
import {
  MUSE_CHAT_CANVAS_HEADER,
  MUSE_CHAT_MESSAGE_HEADER,
  MUSE_CHAT_OBSERVED_HEADER,
  MUSE_CHAT_TURN_HEADER,
} from "@splayflo/wire";
import { LLM_MOCK_HEADER } from "@/constants/server";
import { HTTP_STATUS } from "@/constants/status";
import { checkAccess } from "@/core/auth/checkAccess";
import type { Person } from "@/core/auth/types";
import { logCompletion } from "@/core/db/utils";
import { prepareTextCall } from "@/core/llm/contracts/prepareTextCall";
import type { UsageStore } from "@/core/usage/createUsageStore";
import { textUsageRecord } from "@/core/usage/textUsageRecord";
import type { UsageApp } from "@/core/usage/types";
import { writeUsageRecord } from "@/core/usage/writeUsageRecord";
import type { ChatTurnStore } from "@/domains/muse/agentAccess/createChatTurnStore";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { getErrorStatusCode } from "@/utils/getErrorStatusCode";
import { describeMessagesForLog } from "../describeMessagesForLog";
import type { StreamPart } from "../types";
import { encodeStreamParts } from "./encodeStreamParts";
import { tapDone } from "./tapDone";

type DonePart = Extract<StreamPart, { type: "done" }>;

export type AdminStreamCompletion = (completion: {
  request: Request;
  ancillary: Record<string, unknown>;
  model: string;
  text: string;
}) => void;

/** Native stream admission, usage recording and cancellation for an authenticated caller. */
export async function serveLlmStream(
  request: Request,
  person: Person,
  app: UsageApp,
  usage: UsageStore,
  registry?: ContractRegistry,
  mayDispatch?: () => boolean,
  native?: {
    turns?: ChatTurnStore;
    onAdminStreamCompletion?: AdminStreamCompletion;
  },
  onProviderSettled?: (outcome: "complete" | "interrupted") => void
): Promise<Response> {
  const nativeTurns = native?.turns;
  const origin = request.headers.get("origin");
  const prepared = await prepareTextCall(request, person, registry);
  if (!prepared.ok) {
    return Response.json(prepared.body, { status: prepared.status });
  }
  if (request.signal.aborted || (mayDispatch && !mayDispatch())) {
    return Response.json(
      { error: "Request is no longer authorized" },
      { status: 403 }
    );
  }
  const nodeId = prepared.conversationId;
  const canvasId = request.headers.get(MUSE_CHAT_CANVAS_HEADER) ?? "";
  const messageId = request.headers.get(MUSE_CHAT_MESSAGE_HEADER) ?? "";
  // A current editor uses this id for both a full reply and an explicitly
  // stopped partial, even if it leaves before it receives response headers.
  const turnId = request.headers.get(MUSE_CHAT_TURN_HEADER) ?? "";
  if (
    nativeTurns &&
    nodeId &&
    !(
      canvasId &&
      messageId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
        turnId
      )
    )
  ) {
    return Response.json(
      {
        code: "client_upgrade_required",
        error:
          "Reload Muse before sending this message so its reply can be saved to History.",
      },
      { status: 426 }
    );
  }
  if (
    nativeTurns &&
    nodeId &&
    (messageId === turnId ||
      canvasId.length > 512 ||
      messageId.length > 512 ||
      !nativeTurns.claim(person.id, canvasId, nodeId, turnId, messageId, {
        delivered: false,
        observed: request.headers.get(MUSE_CHAT_OBSERVED_HEADER),
      }))
  ) {
    return Response.json(
      {
        code: "chat_busy",
        error:
          "This attempt is still running or may already have completed. Check History before sending a new message.",
      },
      { status: 409 }
    );
  }
  const { provider, call: common, modelRef } = prepared;
  const body = { model: modelRef, prompt: common.prompt };
  const messages = common.messages;
  const startTime = Date.now();
  const completionPrompt =
    body.prompt ??
    (messages ? describeMessagesForLog(messages) : "No prompt provided");
  const systemPrompt = typeof common.system === "string" ? common.system : null;

  // The provider may send usage after an error or client disconnect.
  let ended = false;
  let terminalState: "complete" | "interrupted" = "interrupted";
  const settled = () => {
    if (nodeId) {
      nativeTurns?.finish(person.id, canvasId, nodeId, turnId, terminalState);
    }
    onProviderSettled?.(terminalState);
  };
  const end = (
    status: "ok" | "failed" | "cancelled",
    done?: DonePart,
    providerError = false
  ): boolean => {
    if (ended) {
      return false;
    }
    ended = true;
    // Usage records the client disconnect. Admission tracks what the provider
    // actually finished, including a done part received after the client left.
    terminalState =
      done && status !== "failed" && !providerError
        ? "complete"
        : "interrupted";
    writeUsageRecord(
      usage,
      textUsageRecord({
        person,
        origin,
        app: origin === null ? "script" : app,
        kind: "stream",
        model: body.model,
        host: provider.id,
        status,
        usage: done?.usage,
        cost: done?.cost,
        startedAt: startTime,
        endedAt: Date.now(),
      })
    );
    return true;
  };

  try {
    const parts = await provider.streamText(common);

    // Tee the port's parts: bytes go to the client, the ending drives logging.
    let disconnected = false;
    const tapped = tapDone(parts, {
      clientDisconnected: () => disconnected || request.signal.aborted,
      onSettled: settled,
      onDone: (done) => {
        if (!end("ok", done)) {
          return;
        }
        logCompletion(
          {
            provider: provider.id,
            model: body.model,
            prompt: completionPrompt,
            systemPrompt,
            response: done.text,
            status: "ok",
            tokensPrompt: done.usage?.inputTokens,
            tokensCompletion: done.usage?.outputTokens,
            tokensTotal: done.usage?.totalTokens,
            latencyMs: Date.now() - startTime,
          },
          person
        );

        if (
          native?.onAdminStreamCompletion &&
          checkAccess(person, { kind: "admin" })
        ) {
          native.onAdminStreamCompletion({
            request,
            ancillary: prepared.ancillary,
            model: body.model,
            text: done.text,
          });
        }
      },
      onError: (error: unknown, done) => {
        if (!end("failed", done)) {
          return;
        }
        logCompletion(
          {
            provider: provider.id,
            model: body.model,
            prompt: completionPrompt,
            response: "",
            status: "error",
            error: getErrorMessage(error),
            tokensPrompt: done?.usage?.inputTokens,
            tokensCompletion: done?.usage?.outputTokens,
            tokensTotal: done?.usage?.totalTokens,
            latencyMs: Date.now() - startTime,
          },
          person
        );
      },
      onCancel: (done, providerError) => {
        if (!end("cancelled", done, providerError)) {
          return;
        }
        logCompletion(
          {
            provider: provider.id,
            model: body.model,
            prompt: completionPrompt,
            systemPrompt,
            response: done?.text ?? "",
            status: "cancelled",
            tokensPrompt: done?.usage?.inputTokens,
            tokensCompletion: done?.usage?.outputTokens,
            tokensTotal: done?.usage?.totalTokens,
            latencyMs: Date.now() - startTime,
          },
          person
        );
      },
    });

    return new Response(
      encodeStreamParts(tapped, () => {
        disconnected = true;
      }),
      {
        headers: {
          ...(nativeTurns && nodeId ? { [MUSE_CHAT_TURN_HEADER]: turnId } : {}),
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
          ...(provider.id === "mock" ? { [LLM_MOCK_HEADER]: "1" } : {}),
        },
      }
    );
  } catch (error: unknown) {
    const message = getErrorMessage(error);
    if (end("failed")) {
      logCompletion(
        {
          provider: provider.id,
          model: body.model,
          prompt: completionPrompt,
          response: "",
          status: "error",
          error: message,
          latencyMs: Date.now() - startTime,
        },
        person
      );
    }
    settled();
    return Response.json(
      { error: message },
      { status: getErrorStatusCode(error) ?? HTTP_STATUS.BAD_GATEWAY }
    );
  }
}
