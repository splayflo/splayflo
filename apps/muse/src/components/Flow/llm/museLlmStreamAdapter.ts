import type { LlmStreamInput, LlmStreamResult } from "@splayflo/flow";
import { decodeStream, isRecord, splitLlmRequestImages } from "@splayflo/flow";
import { llmMockEnabled } from "@splayflo/uikit";
import {
  GENERATION_BRIDGE_PROTOCOL,
  MUSE_CHAT_CANVAS_HEADER,
  MUSE_CHAT_MESSAGE_HEADER,
  MUSE_CHAT_OBSERVED_HEADER,
  MUSE_CHAT_TURN_HEADER,
  MUSE_PROTOCOL_HEADER,
} from "@splayflo/wire";
import { appendMediaPart } from "@/components/Flow/media/appendMediaPart";
import {
  CONNECTION_LOST_ERROR,
  STREAM_IDLE_MS,
} from "@/components/Flow/media/constants";
import { museSession } from "@/session/museSession";
import { personHeaders } from "@/session/personHeaders";
import { sendAcrossSignIn } from "@/session/sendAcrossSignIn";
import type { SessionPort } from "@/session/types";
import { createIdleWatch, type IdleWatch } from "./createIdleWatch";
import { isMockResponse } from "./isMockResponse";

const LLM_URL = `${import.meta.env.PUBLIC_API_BASE_URL ?? import.meta.env.PUBLIC_SERVER_URL ?? "http://localhost:3001"}/api/llm`;
const STREAM_URL = `${LLM_URL}/stream`;
type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

/** One send of the stream request: its response, or why none came. */
type StreamAttempt =
  | { ok: true; response: Response; idle: IdleWatch }
  | { ok: false; error: unknown; idleRanOut: boolean };

export function createMuseLlmStreamAdapter(
  fetchFn: FetchFn = fetch,
  session: SessionPort = museSession,
  protocolFor: (personId: string | null) => number = () =>
    GENERATION_BRIDGE_PROTOCOL
) {
  return async (
    body: LlmStreamInput,
    signal: AbortSignal
  ): Promise<LlmStreamResult> => {
    const personId = session.tabPersonId();
    const modeAtStart = llmMockEnabled();
    const protocol = protocolFor(personId);
    // Multipart: the request as one JSON part, each image as a blob part the
    // browser streams from where it is stored. A JSON body with base64 images
    // built and encoded ~12 MB of string on the main thread for five 2 MB
    // images and froze the canvas for ~400 ms.
    const form = new FormData();
    if ("version" in body) {
      form.append("fields", JSON.stringify(body.manifest));
      for (const file of body.files) {
        appendMediaPart(form, "files", file);
      }
    } else {
      const { fields, images } = splitLlmRequestImages(body);
      form.append(
        "fields",
        JSON.stringify({
          ...fields,
          ...(modeAtStart ? { mock: true } : {}),
        })
      );
      for (const image of images) {
        appendMediaPart(form, "images", image);
      }
    }
    const attempt = await sendAcrossSignIn<StreamAttempt>({
      session,
      signal,
      send: async (requestSignal) => {
        if (modeAtStart !== llmMockEnabled()) {
          throw new Error(
            "Mock LLM changed. Review the request and try again."
          );
        }
        if (session.tabPersonId() !== personId) {
          throw new DOMException(
            "The tab's signed-in person changed.",
            "AbortError"
          );
        }
        // One countdown from send to the last byte, started afresh for a
        // request sent again after sign-in. The server writes a keep-alive
        // line every 10 s, so silence this long means the connection is
        // gone, and the run fails instead of streaming forever.
        const idle = createIdleWatch(STREAM_IDLE_MS);
        try {
          const response = await fetchFn(STREAM_URL, {
            method: "POST",
            body: form,
            headers: {
              ...personHeaders(personId),
              ...("chatTarget" in body && body.chatTarget
                ? {
                    [MUSE_CHAT_CANVAS_HEADER]: body.chatTarget.canvasId,
                    [MUSE_CHAT_MESSAGE_HEADER]: body.chatTarget.messageId,
                    [MUSE_CHAT_TURN_HEADER]: body.chatTarget.turnId,
                    ...(body.chatTarget.observedTurn
                      ? {
                          [MUSE_CHAT_OBSERVED_HEADER]:
                            body.chatTarget.observedTurn,
                        }
                      : {}),
                  }
                : {}),
              [MUSE_PROTOCOL_HEADER]: String(protocol),
            },
            signal: AbortSignal.any([requestSignal, idle.signal]),
          });
          if (response.status === 401) {
            idle.stop();
          }
          return { ok: true, response, idle };
        } catch (error) {
          idle.stop();
          return { ok: false, error, idleRanOut: idle.signal.aborted };
        }
      },
      refused: async (sent, authority) => {
        if (sent.ok) {
          return sent.response.status === 401;
        }
        // No reply. The server refuses a request before it reads the body,
        // and a browser still uploading the images can see that refusal as
        // a broken connection. Ask who is signed in before calling it one.
        return !signal.aborted && session.probeLost(signal, authority);
      },
    });
    if (attempt === null) {
      throw new DOMException("The operation was aborted.", "AbortError");
    }
    if (!attempt.ok) {
      if (attempt.idleRanOut && !signal.aborted) {
        return { ok: false, error: CONNECTION_LOST_ERROR };
      }
      throw attempt.error;
    }
    const { response, idle } = attempt;
    if (!(response.ok && response.body)) {
      let message = `Stream failed (${response.status})`;
      let reason: "contract_changed" | undefined;
      try {
        const payload: unknown = await response.json();
        if (
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
        ) {
          message = payload.error;
          if ("reason" in payload && payload.reason === "contract_changed") {
            reason = "contract_changed";
          }
        }
      } catch {
        // Keep the status message for non-JSON error bodies.
      }
      idle.stop();
      return { ok: false, error: message, ...(reason ? { reason } : {}) };
    }
    return {
      ok: true,
      chatTurnId: response.headers.get(MUSE_CHAT_TURN_HEADER) ?? undefined,
      stream: decodeStream(idle.watch(response.body)),
      ...(isMockResponse(response) ? { mock: true } : {}),
    };
  };
}

export async function readMuseChatTurn(
  canvasId: string,
  nodeId: string,
  signal: AbortSignal,
  requestedMessageId?: string
) {
  const personId = museSession.tabPersonId();
  if (!personId) {
    return null;
  }
  const url = `${LLM_URL}/chat-turn?${new URLSearchParams({ canvasId, nodeId, ...(requestedMessageId ? { messageId: requestedMessageId } : {}) })}`;
  const response = await fetch(url, {
    headers: personHeaders(personId),
    credentials: "include",
    signal,
  });
  if (!response.ok || personId !== museSession.tabPersonId()) {
    return null;
  }
  const body: unknown = await response.json();
  if (!(isRecord(body) && isRecord(body.turn))) {
    return null;
  }
  const { turnId, messageId, state } = body.turn;
  if (
    typeof turnId !== "string" ||
    typeof messageId !== "string" ||
    (state !== "running" &&
      state !== "delivered" &&
      state !== "complete" &&
      state !== "stopped" &&
      state !== "failed" &&
      state !== "interrupted")
  ) {
    return null;
  }
  return { turnId, messageId, state } satisfies {
    turnId: string;
    messageId: string;
    state: typeof state;
  };
}
