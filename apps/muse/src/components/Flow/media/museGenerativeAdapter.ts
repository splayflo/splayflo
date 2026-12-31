import {
  MODEL3D_CREATION_REVISION,
  MODEL3D_REVISION_HEADER,
} from "@splayflo/wire";
import type {
  ImageWarning,
  LlmMediaAdapter,
  LlmStreamAdapter,
  VideoCancelOutcome,
  VideoJobStatusResponse,
  VideoResultOutcome,
  VideoStatusOutcome,
  VideoSubmitResult,
} from "@splayflo/flow";
import {
  encodeJobKey,
  GENERATION_BRIDGE_PROTOCOL,
  isAcceptedProvenance,
  MUSE_PROTOCOL_HEADER,
} from "@splayflo/wire";
import { museEventStream } from "@/events/museEventStream";
import type { JobEventStream } from "@/events/types";
import { museSession } from "@/session/museSession";
import { personHeaders } from "@/session/personHeaders";
import { sendAcrossSignIn } from "@/session/sendAcrossSignIn";
import type { SessionPort } from "@/session/types";
import { API_BASE } from "../apiBase";
import { isMockResponse } from "../llm/isMockResponse";
import { createMuseLlmStreamAdapter } from "../llm/museLlmStreamAdapter";
import { JOB_DEADLINES } from "./constants";
import {
  type BytesReply,
  fetchBytesWithIdleDeadline,
} from "./fetchBytesWithIdleDeadline";
import { fetchJsonWithDeadline, type JsonReply } from "./fetchJsonWithDeadline";
import { jobSubmitForm } from "./jobSubmitForm";
import { sendJobSubmit } from "./sendJobSubmit";
import { toSubmitResult } from "./toSubmitResult";

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * What a request reports when Stop ended its wait for sign-in. The
 * coordinator checks its signal first and treats the run as stopped.
 */
const STOPPED_ERROR = "Stopped";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function stringProperty(
  value: Record<string, unknown>,
  key: string
): string | undefined {
  return typeof value[key] === "string" && value[key] !== ""
    ? value[key]
    : undefined;
}

function isErrorPayload(value: unknown): value is { error: string } {
  return isRecord(value) && typeof value.error === "string";
}

function isImageWarning(value: unknown): value is ImageWarning {
  return (
    isRecord(value) &&
    typeof value.feature === "string" &&
    (value.details === undefined || typeof value.details === "string")
  );
}

function readRetryAfterMs(
  payload: Record<string, unknown>
): number | undefined {
  const raw = payload.retryAfterMs;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : undefined;
}

function isStatusPayload(value: unknown): value is VideoJobStatusResponse {
  if (!isRecord(value)) {
    return false;
  }
  const status = value.status;
  if (
    status !== "queued" &&
    status !== "running" &&
    status !== "ready" &&
    status !== "failed" &&
    status !== "cancelled" &&
    status !== "missing" &&
    status !== "submission_unknown" &&
    status !== "result_unknown"
  ) {
    return false;
  }
  return (
    (value.accepted === undefined || isAcceptedProvenance(value.accepted)) &&
    (value.error === undefined || typeof value.error === "string") &&
    (value.queuePosition === undefined ||
      (typeof value.queuePosition === "number" &&
        Number.isInteger(value.queuePosition) &&
        value.queuePosition >= 0)) &&
    (value.warnings === undefined ||
      (Array.isArray(value.warnings) &&
        value.warnings.every(isImageWarning))) &&
    (value.saving === undefined || typeof value.saving === "boolean")
  );
}

function parseCode(payload: unknown): string | undefined {
  return isRecord(payload) && typeof payload.code === "string"
    ? payload.code
    : undefined;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return;
  }
}

function errorOf(payload: unknown, fallback: string): string {
  return isErrorPayload(payload) && payload.error !== ""
    ? payload.error
    : fallback;
}

function jobUrl(jobId: string, suffix = ""): string {
  const key = encodeJobKey(jobId);
  return `${API_BASE}/api/muse/jobs/${key}${suffix}`;
}

/** A complete 401: the server refused the request for sign-in. */
function isUnauthorized(reply: JsonReply): boolean {
  return reply.ok && reply.status === 401;
}

function statusOutcomeOf(reply: JsonReply): VideoStatusOutcome {
  if (!reply.ok) {
    return { ok: false, code: "retryable", error: reply.error };
  }
  const { payload, status } = reply;
  if (status >= 200 && status < 300 && isStatusPayload(payload)) {
    return { ok: true, status: payload };
  }
  const error = errorOf(payload, `Status failed (HTTP ${status})`);
  const code = parseCode(payload);
  if (
    code === "missing" ||
    code === "prevented" ||
    code === "store_inconsistent"
  ) {
    return { ok: false, code, error };
  }
  const retryAfterMs = isRecord(payload)
    ? readRetryAfterMs(payload)
    : undefined;
  return {
    ok: false,
    code: "retryable",
    error,
    ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
  };
}

function resultOutcomeOf(reply: BytesReply): VideoResultOutcome {
  if (!reply.ok) {
    return { ok: false, code: "retryable", error: reply.error };
  }
  const { response, bytes } = reply;
  if (response.ok) {
    return {
      ok: true,
      blob: new Blob([bytes], {
        type: response.headers.get("Content-Type") ?? "",
      }),
      ...(isMockResponse(response) ? { mock: true } : {}),
    };
  }

  const payload = parseJson(new TextDecoder().decode(bytes));
  const error = errorOf(payload, `Result failed (HTTP ${response.status})`);
  const code = parseCode(payload);
  if (
    code === "job_missing" ||
    code === "prevented" ||
    code === "store_inconsistent" ||
    code === "artifact_missing" ||
    code === "artifact_blocked"
  ) {
    return { ok: false, code, error };
  }
  const retryAfterMs = isRecord(payload)
    ? readRetryAfterMs(payload)
    : undefined;
  if (
    code === "not_ready" &&
    isRecord(payload) &&
    typeof payload.status === "string"
  ) {
    const status = payload.status;
    if (
      status === "queued" ||
      status === "running" ||
      status === "failed" ||
      status === "cancelled" ||
      status === "missing" ||
      status === "submission_unknown" ||
      status === "result_unknown"
    ) {
      return {
        ok: false,
        code: "not_ready",
        status,
        error,
        ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
      };
    }
  }
  return {
    ok: false,
    code: "retryable",
    error,
    ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
  };
}

function cancelOutcomeOf(reply: JsonReply): VideoCancelOutcome {
  if (!reply.ok) {
    return { outcome: "retryable", error: reply.error };
  }
  const { payload, status } = reply;
  if (isRecord(payload) && payload.outcome === "cancelled") {
    return { outcome: "cancelled" };
  }
  if (isRecord(payload) && payload.outcome === "abandoned") {
    return { outcome: "abandoned" };
  }
  if (isRecord(payload) && payload.outcome === "prevented") {
    return { outcome: "prevented" };
  }
  if (isRecord(payload) && payload.outcome === "missing") {
    return { outcome: "missing" };
  }
  if (isRecord(payload) && payload.outcome === "unknown") {
    return { outcome: "unknown" };
  }
  if (isRecord(payload) && payload.outcome === "store_inconsistent") {
    return { outcome: "store_inconsistent" };
  }
  if (
    isRecord(payload) &&
    payload.outcome === "already_terminal" &&
    (payload.status === "ready" ||
      payload.status === "failed" ||
      payload.status === "cancelled")
  ) {
    return {
      outcome: "already_terminal",
      status: payload.status,
    };
  }
  if (isRecord(payload) && payload.outcome === "retryable") {
    const retryAfterMs = readRetryAfterMs(payload);
    return {
      outcome: "retryable",
      error: stringProperty(payload, "error") ?? "Retry cancel",
      ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
    };
  }
  if (status >= 500) {
    return {
      outcome: "retryable",
      error: errorOf(payload, `Cancel failed (HTTP ${status})`),
    };
  }
  return { outcome: "unknown" };
}

/**
 * The job routes, each request bounded by its deadline. A request the server
 * refuses for sign-in (a complete 401, `person_changed` included) is never a
 * failure here: the method waits until this tab's person is signed in again,
 * then sends the same request again. The coordinator sees a slow request.
 *
 * `changeMark` and `waitForChange` go to `events`, by default the tab's one
 * event stream (`museEventStream`), which the sync remote shares. Building the
 * adapter opens nothing: the stream starts at its first use and connects once
 * the session is signed in.
 */
export function createMuseGenerativeAdapter(
  fetchFn: FetchFn = fetch,
  createXhr: () => XMLHttpRequest = () => new XMLHttpRequest(),
  session: SessionPort = museSession,
  events: JobEventStream = museEventStream,
  utilityProtocol?: (personId: string | null) => number
): LlmMediaAdapter & { streamText: LlmStreamAdapter } {
  const headers = () => personHeaders(session.tabPersonId());
  const bridgeHeaders = () => ({
    ...headers(),
    [MUSE_PROTOCOL_HEADER]: String(GENERATION_BRIDGE_PROTOCOL),
  });
  return {
    streamText: createMuseLlmStreamAdapter(fetchFn, session, utilityProtocol),
    jobs: {
      async submit(jobId, input, signal): Promise<VideoSubmitResult> {
        const body = jobSubmitForm(input);
        const reply = await sendAcrossSignIn({
          session,
          signal,
          send: (requestSignal, attempt) =>
            sendJobSubmit({
              createXhr,
              url: jobUrl(jobId),
              body,
              headers: {
                ...bridgeHeaders(),
                ...(input.version === 2 &&
                input.manifest.outputModality === "model" &&
                input.model3dCreationRevision === MODEL3D_CREATION_REVISION
                  ? {
                      [MODEL3D_REVISION_HEADER]: String(
                        input.model3dCreationRevision
                      ),
                    }
                  : {}),
              },
              signal: requestSignal,
              unauthorizedAtHeaders: attempt !== undefined,
            }),
          refused: async (sent, attempt) => {
            if (sent.ok) {
              return sent.status === 401;
            }
            // No reply. The server refuses a request before it reads the
            // body, and a browser still uploading can see that refusal as a
            // broken connection. Ask who is signed in before calling it a
            // network failure.
            return (
              signal?.aborted !== true && session.probeLost(signal, attempt)
            );
          },
        });
        if (reply === null) {
          return {
            ok: false,
            code: "retryable",
            reason: "transport",
            error: "Submit stopped",
          };
        }
        return toSubmitResult(reply);
      },
      async status(jobId, signal): Promise<VideoStatusOutcome> {
        const reply = await sendAcrossSignIn({
          session,
          signal,
          send: (requestSignal, attempt) =>
            fetchJsonWithDeadline({
              fetchFn,
              url: jobUrl(jobId),
              init: { headers: headers() },
              deadlineMs: JOB_DEADLINES.statusMs,
              signal: requestSignal,
              unauthorizedAtHeaders: attempt !== undefined,
            }),
          refused: isUnauthorized,
        });
        return reply === null
          ? { ok: false, code: "retryable", error: STOPPED_ERROR }
          : statusOutcomeOf(reply);
      },
      async result(jobId, options): Promise<VideoResultOutcome> {
        const suffix = options?.retry ? "/result?retry=1" : "/result";
        const signal = options?.signal;
        const reply = await sendAcrossSignIn({
          session,
          signal,
          send: (requestSignal, attempt) =>
            fetchBytesWithIdleDeadline({
              fetchFn,
              url: jobUrl(jobId, suffix),
              requestHeaders: headers(),
              idleMs: JOB_DEADLINES.resultIdleMs,
              signal: requestSignal,
              unauthorizedAtHeaders: attempt !== undefined,
            }),
          refused: (sent) => sent.ok && sent.response.status === 401,
        });
        return reply === null
          ? { ok: false, code: "retryable", error: STOPPED_ERROR }
          : resultOutcomeOf(reply);
      },
      async cancel(jobId, signal): Promise<VideoCancelOutcome> {
        const reply = await sendAcrossSignIn({
          session,
          signal,
          send: (requestSignal, attempt) =>
            fetchJsonWithDeadline({
              fetchFn,
              url: jobUrl(jobId),
              init: { method: "DELETE", headers: bridgeHeaders() },
              deadlineMs: JOB_DEADLINES.cancelMs,
              signal: requestSignal,
              unauthorizedAtHeaders: attempt !== undefined,
            }),
          refused: isUnauthorized,
        });
        return reply === null
          ? { outcome: "retryable", error: STOPPED_ERROR }
          : cancelOutcomeOf(reply);
      },
      changeMark: (jobId, options) => events.changeMark(jobId, options),
      waitForChange: (jobId, mark, options) =>
        events.waitForChange(jobId, mark, options),
    },
  };
}
